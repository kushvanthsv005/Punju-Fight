"""Create random local credentials once, without changing existing settings."""

from pathlib import Path
from secrets import token_urlsafe

p = Path(__file__).with_name(".env")
if not p.exists() and (p.parent / "backend" / ".env").is_file():
    print("Using existing backend/.env. Keep it private.")
elif not p.exists():
    template = p.with_name(".env.example").read_text(encoding="utf8")
    with p.open("x", encoding="utf8") as f:
        f.write(
            template.replace(
                "JWT_SECRET=\n", "JWT_SECRET=" + token_urlsafe(48) + "\n"
            ).replace(
                "POSTGRES_PASSWORD=\n", "POSTGRES_PASSWORD=" + token_urlsafe(36) + "\n"
            )
        )
    print("Created .env with random keys. Keep it private.")
else:
    print("Using existing .env")
