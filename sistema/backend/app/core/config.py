import os

SECRET_KEY = os.getenv("SECRET_KEY", "")
# Com a chave vazia ou curta, qualquer pessoa consegue criar um login válido
if len(SECRET_KEY) < 32:
    raise RuntimeError('SECRET_KEY precisa ter pelo menos 32 caracteres. Gere uma com: python -c "import secrets; print(secrets.token_hex(32))"')

# Alguns provedores entregam a URL como postgres://, que o SQLAlchemy 2 não aceita.
DATABASE_URL = os.environ["DATABASE_URL"].replace("postgres://", "postgresql://", 1)
ADMIN_LOGIN = os.getenv("ADMIN_LOGIN", "").strip().lower()
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "")
DEMO = os.getenv("DEMO", "").lower() == "true"
SITE_URL = os.getenv("SITE_URL", "")
SESSION_DAYS = 30
