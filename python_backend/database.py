import os
import time
from contextlib import contextmanager
from pathlib import Path
from dotenv import load_dotenv
from psycopg2 import pool
from psycopg2.extras import RealDictCursor

_BASE_DIR = Path(__file__).resolve().parent
load_dotenv(_BASE_DIR.parent / ".env", override=False)
load_dotenv(_BASE_DIR / ".env", override=False)

DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError(
        "Variável de ambiente DATABASE_URL não definida. "
        "Configure-a no arquivo .env antes de iniciar o servidor Python."
    )

_connection_pool = pool.ThreadedConnectionPool(
    minconn=1,
    maxconn=10,
    dsn=DATABASE_URL,
    keepalives=1,
    keepalives_idle=30,
    keepalives_interval=10,
    keepalives_count=5,
)


@contextmanager
def get_cursor(commit: bool = False):
    conn = _connection_pool.getconn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            yield cur
            if commit:
                conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        _connection_pool.putconn(conn)


def init_database(retries: int = 3) -> None:
    last_error = None
    for attempt in range(1, retries + 1):
        try:
            with get_cursor(commit=True) as cur:
                # 1. Criar tabelas se não existirem
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS users (
                        id SERIAL PRIMARY KEY,
                        name TEXT NOT NULL,
                        email TEXT UNIQUE NOT NULL,
                        password TEXT NOT NULL,
                        role TEXT NOT NULL DEFAULT 'traveler',
                        pix_key TEXT,
                        is_verified INTEGER DEFAULT 0,
                        verification_status TEXT DEFAULT 'none',
                        verification_docs TEXT,
                        provider TEXT DEFAULT 'local',
                        avatar TEXT,
                        bio TEXT,
                        city TEXT,
                        phone TEXT,
                        cadastur TEXT,
                        languages TEXT,
                        specialties TEXT,
                        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                    );

                    ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT;
                    ALTER TABLE users ADD COLUMN IF NOT EXISTS city TEXT;
                    ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;
                    ALTER TABLE users ADD COLUMN IF NOT EXISTS cadastur TEXT;
                    ALTER TABLE users ADD COLUMN IF NOT EXISTS languages TEXT;
                    ALTER TABLE users ADD COLUMN IF NOT EXISTS specialties TEXT;

                    CREATE TABLE IF NOT EXISTS tours (
                        id SERIAL PRIMARY KEY,
                        guide_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
                        title TEXT NOT NULL,
                        description TEXT,
                        price NUMERIC(10, 2) NOT NULL,
                        location TEXT NOT NULL,
                        address TEXT,
                        lat DOUBLE PRECISION,
                        lng DOUBLE PRECISION,
                        image_url TEXT,
                        available_dates TEXT,
                        available_times TEXT,
                        category TEXT,
                        duration TEXT,
                        difficulty TEXT,
                        max_group_size INTEGER,
                        tour_languages TEXT,
                        cancellation_policy TEXT,
                        accessibility_info TEXT,
                        itinerary_details TEXT,
                        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                    );

                    ALTER TABLE tours ADD COLUMN IF NOT EXISTS itinerary_details TEXT;
                    ALTER TABLE tours ADD COLUMN IF NOT EXISTS available_times TEXT;
                    ALTER TABLE tours ADD COLUMN IF NOT EXISTS category TEXT;
                    ALTER TABLE tours ADD COLUMN IF NOT EXISTS duration TEXT;
                    ALTER TABLE tours ADD COLUMN IF NOT EXISTS difficulty TEXT;
                    ALTER TABLE tours ADD COLUMN IF NOT EXISTS max_group_size INTEGER;
                    ALTER TABLE tours ADD COLUMN IF NOT EXISTS tour_languages TEXT;
                    ALTER TABLE tours ADD COLUMN IF NOT EXISTS cancellation_policy TEXT;
                    ALTER TABLE tours ADD COLUMN IF NOT EXISTS accessibility_info TEXT;

                    CREATE TABLE IF NOT EXISTS bookings (
                        id SERIAL PRIMARY KEY,
                        tour_id INTEGER REFERENCES tours(id) ON DELETE CASCADE,
                        traveler_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
                        status TEXT DEFAULT 'pending',
                        amount NUMERIC(10, 2) NOT NULL,
                        fee_amount NUMERIC(10, 2) NOT NULL,
                        dependents INTEGER DEFAULT 0,
                        tour_date TEXT,
                        tour_time TEXT,
                        receipt_info TEXT,
                        payment_confirmed_at TIMESTAMP WITH TIME ZONE,
                        payment_status TEXT DEFAULT 'pending',
                        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                    );

                    CREATE TABLE IF NOT EXISTS reviews (
                        id SERIAL PRIMARY KEY,
                        tour_id INTEGER REFERENCES tours(id) ON DELETE CASCADE,
                        traveler_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                        rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
                        comment TEXT,
                        traveler_name TEXT,
                        traveler_avatar TEXT,
                        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                    );

                    CREATE TABLE IF NOT EXISTS messages (
                        id SERIAL PRIMARY KEY,
                        tour_id INTEGER REFERENCES tours(id) ON DELETE SET NULL,
                        sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        sender_name TEXT,
                        sender_role TEXT,
                        content TEXT NOT NULL,
                        is_read INTEGER DEFAULT 0,
                        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                    );

                    CREATE TABLE IF NOT EXISTS uploaded_media (
                        id SERIAL PRIMARY KEY,
                        filename TEXT UNIQUE NOT NULL,
                        mime_type TEXT NOT NULL,
                        data BYTEA NOT NULL,
                        size_bytes INTEGER NOT NULL,
                        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                    );

                    CREATE TABLE IF NOT EXISTS guide_applications (
                        id SERIAL PRIMARY KEY,
                        name TEXT NOT NULL,
                        email TEXT NOT NULL,
                        city TEXT NOT NULL,
                        experience TEXT NOT NULL,
                        status TEXT DEFAULT 'pending',
                        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                    );

                    CREATE TABLE IF NOT EXISTS email_logs (
                        id SERIAL PRIMARY KEY,
                        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                        recipient_email TEXT NOT NULL,
                        recipient_name TEXT,
                        email_type TEXT NOT NULL DEFAULT 'welcome',
                        subject TEXT NOT NULL,
                        status TEXT NOT NULL DEFAULT 'pending',
                        provider_message_id TEXT,
                        error_message TEXT,
                        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                    );

                    CREATE TABLE IF NOT EXISTS smtp_settings (
                        id INTEGER PRIMARY KEY DEFAULT 1,
                        smtp_host TEXT NOT NULL DEFAULT 'smtp.gmail.com',
                        smtp_port INTEGER NOT NULL DEFAULT 587,
                        smtp_secure INTEGER NOT NULL DEFAULT 0,
                        smtp_user TEXT NOT NULL DEFAULT 'lucasdias20032002@gmail.com',
                        smtp_pass TEXT NOT NULL DEFAULT '',
                        smtp_from TEXT NOT NULL DEFAULT 'travelSguide <lucasdias20032002@gmail.com>',
                        is_enabled INTEGER NOT NULL DEFAULT 1,
                        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                    );

                    CREATE TABLE IF NOT EXISTS email_recipients (
                        id SERIAL PRIMARY KEY,
                        name TEXT NOT NULL,
                        email TEXT UNIQUE NOT NULL,
                        recipient_type TEXT NOT NULL DEFAULT 'general',
                        notes TEXT,
                        is_active INTEGER NOT NULL DEFAULT 1,
                        last_sent_at TIMESTAMP WITH TIME ZONE,
                        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                    );

                    CREATE TABLE IF NOT EXISTS admin_gate_settings (
                        id INTEGER PRIMARY KEY DEFAULT 1,
                        passcode_hash TEXT NOT NULL,
                        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                    );

                    CREATE TABLE IF NOT EXISTS site_pages (
                        id SERIAL PRIMARY KEY,
                        slug TEXT UNIQUE NOT NULL,
                        title TEXT NOT NULL,
                        subtitle TEXT DEFAULT '',
                        hero_image_url TEXT DEFAULT '',
                        content_json TEXT NOT NULL DEFAULT '{}',
                        is_published INTEGER NOT NULL DEFAULT 1,
                        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                    );
                    """
                )

                # 2. Índices de otimização
                cur.execute(
                    """
                    CREATE INDEX IF NOT EXISTS idx_tours_guide_id ON tours(guide_id);
                    CREATE INDEX IF NOT EXISTS idx_reviews_tour_id ON reviews(tour_id);
                    CREATE INDEX IF NOT EXISTS idx_bookings_tour_id ON bookings(tour_id);
                    CREATE INDEX IF NOT EXISTS idx_bookings_traveler_id ON bookings(traveler_id);
                    CREATE INDEX IF NOT EXISTS idx_messages_participants ON messages(sender_id, receiver_id);
                    CREATE INDEX IF NOT EXISTS idx_messages_tour_id ON messages(tour_id);
                    CREATE INDEX IF NOT EXISTS idx_uploaded_media_filename ON uploaded_media(filename);
                    CREATE INDEX IF NOT EXISTS idx_email_logs_user_id ON email_logs(user_id);
                    CREATE INDEX IF NOT EXISTS idx_email_recipients_email ON email_recipients(email);
                    CREATE INDEX IF NOT EXISTS idx_site_pages_slug ON site_pages(slug);
                    """
                )

                # 3. Garantir configuração padrão SMTP (porta 587 STARTTLS)
                cur.execute(
                    """
                    INSERT INTO smtp_settings (id, smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass, smtp_from, is_enabled)
                    VALUES (1, 'smtp.gmail.com', 587, 0, 'lucasdias20032002@gmail.com', '', 'travelSguide <lucasdias20032002@gmail.com>', 1)
                    ON CONFLICT (id) DO NOTHING
                    """
                )
                cur.execute(
                    """
                    UPDATE smtp_settings
                    SET smtp_host = 'smtp.gmail.com',
                        smtp_port = 587,
                        smtp_secure = 0,
                        smtp_user = 'lucasdias20032002@gmail.com',
                        smtp_from = 'travelSguide <lucasdias20032002@gmail.com>',
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = 1
                      AND smtp_user = 'contato.softdesk@gmail.com'
                      AND COALESCE(smtp_pass, '') = ''
                    """
                )

                # 4. Garantir Admin padrão
                admin_email = "admin@travelsguide.com.br"
                cur.execute("SELECT id FROM users WHERE email = %s", (admin_email,))
                if cur.fetchone() is None:
                    cur.execute(
                        "INSERT INTO users (name, email, password, role, pix_key) VALUES (%s, %s, %s, %s, %s)",
                        ("Admin", admin_email, "admin123", "admin", "10907241956"),
                    )

                # 4. Garantir Guia padrão
                guide_email = "guia@exemplo.com"
                cur.execute("SELECT id FROM users WHERE email = %s", (guide_email,))
                row = cur.fetchone()
                if row is None:
                    cur.execute(
                        """
                        INSERT INTO users (name, email, password, role, pix_key, is_verified, verification_status, bio, city, phone, cadastur, languages, specialties)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        RETURNING id
                        """,
                        (
                            "João Silva",
                            guide_email,
                            "guia123",
                            "guide",
                            "12345678900",
                            1,
                            "verified",
                            "Guia credenciado apaixonado por história, trilhas e cultura brasileira. Passeios personalizados com foco em segurança e autenticidade.",
                            "Florianópolis, SC",
                            "(48) 99659-7742",
                            "24.098765.10-1",
                            "Português, Inglês, Espanhol",
                            "Histórico, Trilhas, Gastronomia",
                        ),
                    )
                    guide_id = cur.fetchone()["id"]
                else:
                    guide_id = row["id"]

                # 5. Garantir passeios iniciais se vazio
                cur.execute("SELECT COUNT(*)::int AS c FROM tours")
                if cur.fetchone()["c"] == 0:
                    cur.execute(
                        """
                        INSERT INTO tours (guide_id, title, description, price, location, address, lat, lng, available_dates, image_url)
                        VALUES
                        (%s, 'Tour Histórico no Rio', 'Explore as belezas do centro histórico do Rio de Janeiro com um guia local credenciado.', 150.00, 'Rio de Janeiro, RJ', 'Praça XV de Novembro, s/n - Centro Histórico, Rio de Janeiro - RJ, 20010-010', -22.9035, -43.1729, '2026-02-25,2026-02-26,2026-02-27,2026-02-28', 'https://images.unsplash.com/photo-1483729558449-99ef09a8c325?q=80&w=1200&auto=format&fit=crop,https://images.unsplash.com/photo-1516306580123-e6e52b1b7b5f?q=80&w=1200&auto=format&fit=crop,https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=80&w=1200&auto=format&fit=crop'),
                        (%s, 'Trilha da Pedra do Baú', 'Uma aventura incrível nas montanhas de São Bento do Sapucaí com vista deslumbrante.', 220.00, 'São Bento do Sapucaí, SP', 'Estrada da Pedra do Baú, s/n - Bairro do Paiol Grande, São Bento do Sapucaí - SP, 12490-000', -22.6826, -45.6592, '2026-02-25,2026-02-27,2026-03-01', 'https://images.unsplash.com/photo-1580619305218-8423a7ef79b4?q=80&w=1200&auto=format&fit=crop,https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=1200&auto=format&fit=crop,https://images.unsplash.com/photo-1486870591958-9b9d0d1dda99?q=80&w=1200&auto=format&fit=crop'),
                        (%s, 'Gastronomia em Salvador', 'Descubra os melhores sabores e histórias da culinária baiana no Pelourinho e Mercado Modelo.', 180.00, 'Salvador, BA', 'Largo do Pelourinho, s/n - Pelourinho, Salvador - BA, 40026-280', -12.9714, -38.5080, '2026-02-26,2026-02-28', 'https://images.unsplash.com/photo-1599408162165-01a2944579bb?q=80&w=1200&auto=format&fit=crop,https://images.unsplash.com/photo-1571407970349-bc81e7e96d47?q=80&w=1200&auto=format&fit=crop,https://images.unsplash.com/photo-1555396273-367ea4eb4db5?q=80&w=1200&auto=format&fit=crop'),
                        (%s, 'Tour Histórico em Florianópolis', 'Explore as belezas e histórias do centro histórico da Ilha da Magia, Mercado Público e Praça XV com um guia local.', 150.00, 'Florianópolis, SC', 'Praça XV de Novembro, Centro Histórico, Florianópolis - SC, 88010-400', -27.5973, -48.5496, '2026-02-25,2026-02-26,2026-02-27,2026-02-28,2026-03-01,2026-03-02', 'https://images.unsplash.com/photo-1578002573559-689b0bb4343a?q=80&w=1200&auto=format&fit=crop,https://images.unsplash.com/photo-1596701062351-8c2c14d1fdd0?q=80&w=1200&auto=format&fit=crop,https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=1200&auto=format&fit=crop,https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=1200&auto=format&fit=crop')
                        """,
                        (guide_id, guide_id, guide_id, guide_id),
                    )

                # 5b. Páginas institucionais padrão (CMS)
                import json as _json
                default_pages = [
                    (
                        "home",
                        "Página Inicial",
                        "Descubra destinos incríveis com guias locais",
                        "https://images.unsplash.com/photo-1502923466035-21b97aeb9ac4?q=80&w=1000&auto=format&fit=crop",
                        _json.dumps({
                            "hero_title_1": "Descubra destinos incríveis com",
                            "hero_title_highlight": "guias locais",
                            "hero_subtitle": "Experiências autênticas, roteiros personalizados e a segurança de explorar novos destinos com quem realmente conhece cada canto.",
                            "hero_explore_btn": "Explorar Passeios",
                            "hero_guide_btn": "Seja um Guia",
                            "pillars": [
                                {"title": "Pagamentos Seguros", "description": "Seu dinheiro fica protegido na plataforma até o passeio ser concluído."},
                                {"title": "Guias Verificados", "description": "Todos os nossos guias passam por validação de documentos e experiência."},
                                {"title": "Reserva Fácil", "description": "Escolha a data, adicione acompanhantes e receba seu voucher na hora."},
                            ],
                        }, ensure_ascii=False),
                    ),
                    (
                        "about",
                        "Sobre Nós",
                        "Transformando a forma como viajantes descobrem destinos e se conectam com guias locais.",
                        "https://images.unsplash.com/photo-1578002573559-689b0bb4343a?q=80&w=1000&auto=format&fit=crop",
                        _json.dumps({
                            "lead": "Nossa empresa nasceu com o propósito de transformar a forma como viajantes descobrem destinos e se conectam com guias locais em Santa Catarina.",
                            "paragraphs": [
                                "Acreditamos que cada viagem deve ser uma experiência autêntica, segura e personalizada, aproximando pessoas e culturas de maneira simples e acessível. Criamos uma plataforma moderna que facilita o encontro entre quem deseja explorar e quem conhece profundamente cada detalhe da região."
                            ],
                            "highlight": "O projeto foi desenvolvido pela SoftDesk, empresa especializada em soluções tecnológicas inovadoras e escaláveis. Com foco em performance, segurança e experiência do usuário, a SoftDesk aplicou as melhores práticas de desenvolvimento para garantir uma plataforma confiável e preparada para crescer.",
                            "closing_paragraphs": [
                                "Nosso compromisso é valorizar o turismo local, fortalecer guias independentes e oferecer aos viajantes experiências únicas e memoráveis. Trabalhamos para criar um ambiente transparente, com avaliações reais, pagamentos seguros e comunicação facilitada.",
                                "Mais do que um aplicativo, somos um ecossistema que impulsiona a economia regional e promove conexões genuínas. Começamos em Santa Catarina, mas nossa visão é expandir para novos destinos, levando nossa proposta de turismo inteligente para todo o Brasil e, futuramente, para o mundo."
                            ],
                            "closing_cta": "Estamos apenas no começo de uma jornada que une tecnologia, turismo e pessoas. E convidamos você a fazer parte dela.",
                        }, ensure_ascii=False),
                    ),
                    (
                        "help",
                        "Central de Ajuda",
                        "Como podemos ajudar você hoje?",
                        "",
                        _json.dumps({
                            "whatsapp": "(48) 99659-7742",
                            "whatsapp_url": "https://wa.me/5548996597742",
                            "whatsapp_note": "* Apenas WhatsApp",
                            "email": "contato.softdesk@gmail.com",
                            "banner_title": "Ainda tem dúvidas?",
                            "banner_description": "Nossa equipe está pronta para ajudar você a ter a melhor experiência possível em Santa Catarina.",
                            "faqs": [
                                {"question": "Como funciona o pagamento via Pix?", "answer": "Após escolher data, horário e acompanhantes, você realiza o pagamento via Pix e envia o comprovante na reserva para liberação segura ao guia."},
                                {"question": "Como falar com o guia antes do passeio?", "answer": "Use o chat em tempo real disponível na página do passeio ou no menu superior após entrar na sua conta."},
                            ],
                        }, ensure_ascii=False),
                    ),
                    (
                        "terms",
                        "Termos de Uso",
                        "Regras e condições gerais de utilização da travelSguide.",
                        "",
                        _json.dumps({
                            "last_updated": "24 de fevereiro de 2026",
                            "sections": [
                                {"title": "1. Aceitação dos Termos", "body": "Ao acessar e usar a plataforma travelSguide, você concorda em cumprir e estar vinculado a estes Termos de Uso. Se você não concordar com qualquer parte destes termos, não deverá utilizar nossos serviços."},
                                {"title": "2. Descrição do Serviço", "body": "A travelSguide é uma plataforma que conecta viajantes a guias de turismo locais em Santa Catarina. Facilitamos a reserva de passeios e experiências, mas não somos os prestadores diretos dos serviços de guia."},
                                {"title": "3. Responsabilidades do Usuário", "body": "Os usuários são responsáveis por fornecer informações precisas em seus perfis e reservas. Viajantes devem respeitar as orientações dos guias e as leis locais durante os passeios."},
                                {"title": "4. Pagamentos e Cancelamentos", "body": "Os pagamentos são processados de forma segura. O valor pago pelo viajante é retido pela plataforma e liberado ao guia somente após a realização do passeio ou autorização do viajante, garantindo segurança para ambas as partes."},
                                {"title": "5. Propriedade Intelectual", "body": "Todo o conteúdo da plataforma, incluindo design, textos e marcas, é de propriedade da travelSguide ou de seus licenciadores, sendo protegido por leis de direitos autorais."},
                            ],
                        }, ensure_ascii=False),
                    ),
                    (
                        "privacy",
                        "Política de Privacidade",
                        "Transparência sobre coleta, uso e proteção de dados.",
                        "",
                        _json.dumps({
                            "last_updated": "24 de fevereiro de 2026",
                            "sections": [
                                {"title": "1. Coleta de Informações", "body": "Coletamos informações que você nos fornece diretamente, como nome, e-mail e dados de perfil, além de informações sobre suas reservas e interações na plataforma."},
                                {"title": "2. Uso dos Dados", "body": "Seus dados são utilizados para processar reservas, personalizar sua experiência, garantir a segurança da plataforma e enviar comunicações importantes sobre seus passeios."},
                                {"title": "3. Compartilhamento de Informações", "body": "Compartilhamos informações necessárias entre viajantes e guias para a realização dos passeios. Não vendemos seus dados pessoais a terceiros."},
                                {"title": "4. Segurança", "body": "Implementamos medidas de segurança técnicas e organizacionais para proteger seus dados contra acesso não autorizado ou perda."},
                            ],
                        }, ensure_ascii=False),
                    ),
                ]
                for slug, title, subtitle, hero_img, c_json in default_pages:
                    cur.execute(
                        """
                        INSERT INTO site_pages (slug, title, subtitle, hero_image_url, content_json, is_published)
                        VALUES (%s, %s, %s, %s, %s, 1)
                        ON CONFLICT (slug) DO NOTHING
                        """,
                        (slug, title, subtitle, hero_img, c_json),
                    )

                # 6. Sincronizar sequências
                for tbl in (
                    "users",
                    "tours",
                    "bookings",
                    "reviews",
                    "messages",
                    "uploaded_media",
                    "guide_applications",
                    "email_logs",
                    "email_recipients",
                    "site_pages",
                ):
                    cur.execute(
                        f"SELECT setval(pg_get_serial_sequence('{tbl}', 'id'), COALESCE((SELECT MAX(id) FROM {tbl}), 1), true)"
                    )

            print("Banco de dados Neon PostgreSQL inicializado e sincronizado com sucesso (Python)!")
            return
        except Exception as exc:
            last_error = exc
            print(f"Tentativa {attempt}/{retries} de conexão ao Neon falhou: {exc}")
            time.sleep(1.5 * attempt)

    if last_error:
        raise last_error
