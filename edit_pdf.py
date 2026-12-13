"""Sandbox-only PDF edits. Match PDFium geometry to independent PDF strings."""
import io
import json
import encodings.utf_16_le, encodings.utf_16_be
import sys
import pikepdf as q
import pypdfium2 as f

class Unsupported(Exception):
    pass

def require(ok, message="This layout can’t be edited reliably. Try a simpler PDF."):
    if not ok:
        raise Unsupported(message)

def geometry(page):
    tp = page.get_textpage()
    objects = page.get_objects(filter=[f.raw.FPDF_PAGEOBJ_TEXT], textpage=tp, max_depth=1)
    return [(o.extract(), o.get_bounds(), o.get_matrix().get(), o.get_font_size(),
             o.get_font().get_base_name(), f.raw.FPDFTextObj_GetTextRenderMode(o))
            for o in objects]

def lines(page, objects, w, h):
    # Do not guess at glyph IDs, positioning arrays, tagged alternate text,
    # clipping paths, or text that advances a subsequent run.
    stream = list(q.parse_content_stream(page))
    ops = [str(i.operator) for i in stream]
    if set(ops) & {"BDC","W","W*","'","\"","TJ","Do"} or ops.count("Tj") != len(objects):
        return stream, {}
    fonts = page.Resources.get("/Font", {})
    allowed = set()
    for font in fonts.values():
        name = str(font.get("/BaseFont",""))[1:]
        if (font.get("/Subtype")=="/Type1" and "/ToUnicode" not in font
            and "/FontDescriptor" not in font and "/Widths" not in font
            and str(font.get("/Encoding","/StandardEncoding")) in ("/StandardEncoding","/WinAnsiEncoding")
            and name.split("-")[0] in ("Helvetica","Times","Courier")):
            allowed.add(name)
        else:
            return stream, {}
    result = {}
    for j, i in enumerate(k for k, op in enumerate(ops) if op=="Tj"):
        value, (left,bottom,right,top), matrix, size, name, mode = objects[j]
        raw = bytes(stream[i].operands[0])
        a,b,c,d,x,y = matrix
        if (ops[i+1:i+2] not in (["ET"],["T*"],["Tm"],["Td"],["TD"])
            or mode != 0 or name not in allowed or b or c or a<=0 or abs(a-d)>.001
            or not raw.isascii() or not raw.decode().isprintable()
            or raw.decode().split()!=value.split() or not value.strip()
            or not (0<=x<right<=w and 0<=bottom<top<=h)):
            continue
        limit = min([w]+[box[0] for k,(_,box,*_) in enumerate(objects)
                        if k!=j and box[0]>x and box[1]<top and box[3]>bottom])
        if limit < right:
            continue
        result[j] = dict(id=j, index=i, text=raw.decode(), x=x, y=h-y,
                         size=size*d, width=right-x, limit=limit, font=name)
    return stream, result

def annotate(pdf, page, text, x, y, w, h):
    # Explicit FreeText annotation with its own appearance for consistent renders.
    width = len(text)*8.4+6
    require(0<=x<=w-width and 0<=y<=h-21, "Annotation won’t fit. Shorten it or move it away from the edge.")
    font = q.Dictionary(Type=q.Name.Font, Subtype=q.Name.Type1, BaseFont=q.Name.Courier)
    ap = pdf.make_stream(b"BT /F 14 Tf 0.06 0.22 0.18 rg 3 6 Td "+q.String(text).unparse()+b" Tj ET")
    ap.Type, ap.Subtype = q.Name.XObject, q.Name.Form
    ap.BBox = [0,0,width,21]
    ap.Resources = q.Dictionary(Font=q.Dictionary(F=font))
    note = q.Dictionary(Type=q.Name.Annot, Subtype=q.Name.FreeText, F=4,
        Rect=[x,h-y-21,x+width,h-y], Contents=text, DA="/Cour 14 Tf 0 g",
        Border=[0,0,0], AP=q.Dictionary(N=ap))
    page.obj.Annots = q.Array(list(page.obj.get("/Annots",[]))+[pdf.make_indirect(note)])

def edit(data, req):
    pdf = q.open(io.BytesIO(data), attempt_recovery=False)
    doc = f.PdfDocument(data)
    require(not pdf.is_encrypted and "/AcroForm" not in pdf.Root,
            "Encrypted, signed or interactive form PDFs aren’t supported.")
    selected = req.get("page")
    actions = req["actions"]
    require(type(actions) is list and len(actions)<=100,"Use up to 100 edits per draft.")
    pages = {a["page"] for a in actions}
    if selected is not None:
        pages.add(selected)
    require(0<len(pages)<=20,"Edit up to 20 pages at a time.")
    meta = {"count":len(doc)}
    checks = {}
    for n in pages:
        require(type(n) is int and 1<=n<=len(doc))
        page, view = pdf.pages[n-1], doc[n-1]
        w,h = view.get_size()
        require(not view.get_rotation() and view.get_bbox()==(0,0,w,h) and 0<w<=10000 and 0<h<=10000,
                "This rotated or offset page isn’t supported. Switch pages or replace the PDF.")
        orig = geometry(view)
        stream, blocks = lines(page,orig,w,h)
        changed = {}
        for action in actions:
            if action["page"]!=n:
                continue
            text = action["text"]
            require(isinstance(text,str) and text.isascii() and text.isprintable() and text.strip() and len(text)<=300,
                    "Use 1–300 printable English letters, numbers or basic punctuation.")
            if action["kind"]=="note":
                annotate(pdf,page,text,action["x"],action["y"],w,h)
            else:
                j = action["id"]
                require(action["kind"]=="replace" and type(j) is int and j in blocks and j not in changed)
                block = blocks[j]
                require(text!=block["text"],"Change the text first.")
                stream[block["index"]] = q.ContentStreamInstruction([q.String(text)],q.Operator("Tj"))
                block["text"] = changed[j] = text
        if changed:
            page.obj.Contents = pdf.make_stream(q.unparse_content_stream(stream))
            checks[n] = orig, blocks, changed
        if n==selected:
            meta.update(w=w,h=h,blocks=list(blocks.values()),total=len(orig))
    if not actions:
        return meta,b""
    buf = io.BytesIO()
    pdf.save(buf)
    result = buf.getvalue()
    require(len(result)<=10*1024**2,"The edited PDF exceeds 10 MiB.")
    final = f.PdfDocument(result)
    for n,(orig,blocks,changed) in checks.items():
        view = final[n-1]
        after = geometry(view)
        require(len(after)==len(orig))
        for j,(value,box,*_) in enumerate(after):
            if j not in changed:
                require(after[j]==orig[j])
                continue
            block = blocks[j]
            require(box[0]>=0 and box[2]<=block["limit"] and box[1]>=0 and box[3]<=view.get_height(),
                    f"Page {n} · Replacement won’t fit. Use shorter text.")
            require(value.split()==changed[j].split(),"This font can’t represent the change. Use an annotation.")
            block["width"] = box[2]-block["x"]
    return meta,result

def run():
    try:
        req = json.loads(sys.stdin.buffer.readline(131073))
        meta,output = edit(sys.stdin.buffer.read(10*1024**2+1),req)
    except Unsupported as e:
        meta,output = {"error":str(e)},b""
    except Exception as exc:
        print(repr(exc),file=sys.stderr)
        meta,output = {"error":"Couldn’t edit this PDF reliably. Check the page and edits or replace the PDF."},b""
    sys.stdout.buffer.write(json.dumps(meta,allow_nan=False).encode()+b"\n"+output)
