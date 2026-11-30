# Backend Python (FastAPI + Neon PostgreSQL) — Guia para Windows

Versão exportável completa do backend do **travelSguide** em Python utilizando **FastAPI**, **Uvicorn** e **psycopg2** conectado diretamente ao banco **Neon PostgreSQL**.

---

## Pré-requisitos no Windows

1. **Python 3.10 ou superior**:
   - Baixe em [python.org/downloads](https://www.python.org/downloads/windows/).
   - Durante a instalação, marque a opção **"Add python.exe to PATH"**.
   - Confirme no terminal:
     ```powershell
     python --version
     ```
2. *(Opcional)* **Node.js 18+** caso queira compilar o frontend React (`dist/`) para ser servido diretamente pelo Python.

---

## Passo a passo de instalação e execução (Windows)

### 1. Abra a pasta `python_backend`
No **PowerShell** ou **Prompt de Comando (CMD)**, navegue até a pasta do projeto:
```powershell
cd caminho\para\o\projeto\python_backend
```

### 2. Crie e ative o ambiente virtual (`.venv`)

Crie o ambiente virtual:
```powershell
python -m venv .venv
```

Ative conforme o terminal que você estiver usando:

- **No PowerShell:**
  ```powershell
  .\.venv\Scripts\Activate.ps1
  ```
  > **Se aparecer erro de política de execução no PowerShell**, rode este comando uma única vez e depois tente ativar novamente:
  > ```powershell
  > Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
  > ```

- **No Prompt de Comando (CMD):**
  ```bat
  .venv\Scripts\activate.bat
  ```

Quando ativado, você verá `(.venv)` no início da linha do terminal.

### 3. Instale as dependências
```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 4. Configure as variáveis de ambiente (`.env`)

Crie o arquivo `.env` a partir do `.env.example`:

- **No PowerShell:**
  ```powershell
  Copy-Item .env.example .env
  ```
- **No Prompt de Comando (CMD):**
  ```bat
  copy .env.example .env
  ```

Abra o arquivo `.env` (por exemplo, com `notepad .env`) e preencha a sua string de conexão do Neon PostgreSQL:
```env
DATABASE_URL=postgresql://usuario:senha@ep-seu-host.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require
SMTP_USER=seu-email@gmail.com
SMTP_PASS=sua-senha-de-app
PORT=8000
```

### 5. Execute o servidor Python

Você pode iniciar diretamente com `python main.py` ou via `uvicorn`:
```powershell
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Após iniciar, a API estará disponível em:
- **API:** `http://localhost:8000`
- **Documentação interativa (Swagger):** `http://localhost:8000/docs`
- **Health check do banco:** `http://localhost:8000/api/health`

---

## (Opcional) Servir o Frontend React junto com o Python

O `main.py` detecta automaticamente a pasta `..\dist` na raiz do projeto. Para gerar o frontend no Windows e acessá-lo direto pelo servidor Python:

1. Na raiz do projeto (uma pasta acima de `python_backend`):
   ```powershell
   cd ..
   npm install
   npm run build
   ```
2. Volte para `python_backend` e inicie o servidor:
   ```powershell
   cd python_backend
   uvicorn main:app --host 0.0.0.0 --port 8000
   ```
3. Acesse `http://localhost:8000` no navegador.

---

## Solução de problemas comuns no Windows

- **`python` não é reconhecido:** tente usar `py -m venv .venv` ou reinstale o Python marcando **"Add python.exe to PATH"**.
- **Erro de conexão SSL com o Neon:** verifique se a `DATABASE_URL` no `.env` termina com `?sslmode=require&channel_binding=require` e se não há espaços ou aspas extras.
- **Porta `8000` já em uso:** altere `PORT=8001` no `.env` ou rode `uvicorn main:app --host 0.0.0.0 --port 8001`.

---

## Endpoints incluídos
- **Autenticação e Perfis:** `/api/login`, `/api/register`, `/api/auth/social`, `/api/users/{id}`
- **Passeios e Fotos:** `/api/tours`, `/api/tours/{id}`, `/api/upload`, `/uploads/{filename}`, `/api/tours/{id}/photos`
- **Reservas e Pagamentos:** `/api/bookings`, `/api/bookings/{id}/confirm-payment`, `/api/admin/bookings`, `/api/admin/authorize/{id}`, `/api/admin/reject/{id}`
- **Avaliações:** `/api/tours/{id}/reviews`, `/api/reviews`
- **Verificações e Candidaturas:** `/api/guide-application`, `/api/admin/guide-applications`, `/api/verify/request`, `/api/admin/verifications`
- **Chat em Tempo Real:** `/api/messages`, `/api/conversations`, `/api/unread-messages-count` e WebSocket `/`
- **Saúde do Banco:** `/api/health`

