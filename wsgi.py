import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from server import application, seed_records_if_empty, write_records_bundle  # noqa: E402

seed_records_if_empty()
write_records_bundle()
