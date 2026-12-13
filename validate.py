import io, sys, resource

resource.setrlimit(resource.RLIMIT_CPU, (4, 5))
import pikepdf

with pikepdf.open(io.BytesIO(sys.stdin.buffer.read()), attempt_recovery=False) as pdf:
    sys.exit(int(pdf.is_encrypted or not len(pdf.pages)))
