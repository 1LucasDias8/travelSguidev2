import express from "express";
import http from "http";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import nodemailer from "nodemailer";
import pg from "pg";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.basename(__dirname) === "api" ? path.resolve(__dirname, "..") : __dirname;
const isVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);

dotenv.config({
  path: path.join(projectRoot, ".env"),
  override: process.env.DATABASE_URL !== "",
});
dotenv.config();

function resolveDatabaseConnectionString(): string {
  const directUrl = [
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.POSTGRES_PRISMA_URL,
    process.env.DATABASE_URL_UNPOOLED,
    process.env.POSTGRES_URL_NON_POOLING,
    process.env.POSTGRES_URL_NO_SSL,
  ]
    .map((v) => (v || "").trim())
    .find(Boolean);

  if (directUrl) return directUrl;

  const pgHost = (process.env.PGHOST || process.env.POSTGRES_HOST || "").trim();
  const pgUser = (process.env.PGUSER || process.env.POSTGRES_USER || "").trim();
  const pgPassword = (process.env.PGPASSWORD || process.env.POSTGRES_PASSWORD || "").trim();
  const pgDatabase = (process.env.PGDATABASE || process.env.POSTGRES_DATABASE || "").trim();

  if (pgHost && pgUser && pgDatabase) {
    const auth = pgPassword
      ? `${encodeURIComponent(pgUser)}:${encodeURIComponent(pgPassword)}`
      : encodeURIComponent(pgUser);
    const isLocal = pgHost === "localhost" || pgHost === "127.0.0.1";
    return `postgresql://${auth}@${pgHost}/${encodeURIComponent(pgDatabase)}${isLocal ? "" : "?sslmode=require"}`;
  }

  return "";
}

const connectionString = resolveDatabaseConnectionString();
const isDatabaseConfigured = Boolean(connectionString);
if (!isDatabaseConfigured) {
  console.warn(
    "Aviso: variável de ambiente DATABASE_URL não definida neste ambiente. Usando banco SQLite embarcado como contingência automática."
  );
}

const isLocalPostgres =
  connectionString.includes("localhost") || connectionString.includes("127.0.0.1");
const isExplicitNoSsl =
  connectionString.includes("sslmode=disable") ||
  (!process.env.DATABASE_URL &&
    !process.env.POSTGRES_URL &&
    Boolean(process.env.POSTGRES_URL_NO_SSL));

const rawPool = isDatabaseConfigured
  ? new pg.Pool({
      connectionString,
      ssl: isLocalPostgres || isExplicitNoSsl ? undefined : { rejectUnauthorized: true },
      max: isVercel ? 4 : 10,
      idleTimeoutMillis: isVercel ? 10000 : 30000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    })
  : null;

if (rawPool) {
  rawPool.on("error", (err) => {
    console.error("Erro inesperado em cliente ocioso do pool Neon PostgreSQL:", err);
  });
}

let sqliteDbInstance: any = null;
let sqliteDbPromise: Promise<any> | null = null;

async function getSqliteDb() {
  if (sqliteDbInstance) return sqliteDbInstance;
  if (!sqliteDbPromise) {
    sqliteDbPromise = (async () => {
      const sqliteMod = "node:sqlite";
      const { DatabaseSync } = (await import(/* @vite-ignore */ sqliteMod)) as any;
      const dbPath = isVercel
        ? path.join("/tmp", "travelsguide.db")
        : path.join(projectRoot, "travelsguide.db");
      try {
        sqliteDbInstance = new DatabaseSync(dbPath);
      } catch {
        sqliteDbInstance = new DatabaseSync(":memory:");
      }
      sqliteDbInstance.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
      return sqliteDbInstance;
    })();
  }
  return sqliteDbPromise;
}

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let inSingleQuote = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== "\\") {
      if (inSingleQuote && sql[i + 1] === "'") {
        current += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      current += ch;
    } else if (ch === ";" && !inSingleQuote) {
      if (current.trim()) statements.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

function replacePgParamsOutsideQuotes(sql: string): string {
  let out = "";
  let inSingleQuote = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== "\\") {
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === "$" && !inSingleQuote && /\d/.test(sql[i + 1] || "")) {
      let j = i + 1;
      while (j < sql.length && /\d/.test(sql[j])) j++;
      out += `?${sql.slice(i + 1, j)}`;
      i = j - 1;
    } else {
      out += ch;
    }
  }
  return out;
}

function translatePgToSqlite(sql: string): string {
  let s = sql
    .replace(/SERIAL\s+PRIMARY\s+KEY/gi, "INTEGER PRIMARY KEY AUTOINCREMENT")
    .replace(/TIMESTAMP\s+WITH\s+TIME\s+ZONE\s+DEFAULT\s+CURRENT_TIMESTAMP/gi, "TEXT DEFAULT CURRENT_TIMESTAMP")
    .replace(/DOUBLE\s+PRECISION/gi, "REAL")
    .replace(/NUMERIC\s*\(\s*10\s*,\s*2\s*\)/gi, "REAL")
    .replace(/\bBYTEA\b/gi, "BLOB")
    .replace(/ALTER\s+TABLE\s+(\w+)\s+ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS/gi, "ALTER TABLE $1 ADD COLUMN")
    .replace(/NOW\(\)\s*-\s*INTERVAL\s*'(\d+)\s+days?'/gi, "datetime('now', '-$1 days')")
    .replace(/\bNOW\(\)/gi, "CURRENT_TIMESTAMP")
    .replace(/::(?:numeric|float|int|text|boolean)\b/gi, "")
    .replace(/\bILIKE\b/gi, "LIKE");
  return replacePgParamsOutsideQuotes(s);
}

function normalizeSqliteRow(row: any): any {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(row || {})) {
    if (typeof v === "bigint") out[k] = Number(v);
    else if (v instanceof Uint8Array && !Buffer.isBuffer(v)) out[k] = Buffer.from(v);
    else out[k] = v;
  }
  return out;
}

async function runSqliteQuery(text: string, params?: any[]): Promise<{ rows: any[]; rowCount: number }> {
  const db = await getSqliteDb();
  const trimmed = text.trim();
  if (/pg_get_serial_sequence|setval\(/i.test(trimmed)) {
    return { rows: [], rowCount: 0 };
  }

  const boundParams = (params || []).map((p) => {
    if (p === undefined) return null;
    if (typeof p === "boolean") return p ? 1 : 0;
    return p;
  });

  if (boundParams.length === 0) {
    const stmts = splitSqlStatements(trimmed);
    if (stmts.length > 1 || /^\s*(CREATE|ALTER|DROP|PRAGMA)\b/i.test(trimmed)) {
      for (const rawStmt of stmts) {
        if (/pg_get_serial_sequence|setval\(/i.test(rawStmt)) continue;
        const translated = translatePgToSqlite(rawStmt);
        try {
          db.exec(translated);
        } catch (err: any) {
          if (/duplicate column name/i.test(err?.message || "")) continue;
          throw err;
        }
      }
      return { rows: [], rowCount: 0 };
    }
  }

  const translated = translatePgToSqlite(trimmed);
  try {
    const stmt = db.prepare(translated);
    const hasReturning = /\bRETURNING\b/i.test(translated);
    const isSelect = /^\s*(SELECT|WITH|PRAGMA)\b/i.test(translated);
    if (isSelect || hasReturning) {
      const rows = stmt.all(...boundParams).map(normalizeSqliteRow);
      return { rows, rowCount: rows.length };
    }
    const info = stmt.run(...boundParams);
    return { rows: [], rowCount: Number(info?.changes ?? 0) };
  } catch (err: any) {
    if (/UNIQUE constraint failed/i.test(err?.message || "")) {
      err.code = "23505";
    }
    throw err;
  }
}

const sqlitePoolShim = {
  query: runSqliteQuery,
  connect: async () => ({
    query: runSqliteQuery,
    release: () => undefined,
  }),
  on: () => undefined,
} as unknown as pg.Pool;

const pool = (rawPool ?? sqlitePoolShim) as pg.Pool;

let initPromise: Promise<void> | null = null;
let isDatabaseReady = false;

function ensureDatabaseInitialized() {
  if (!initPromise) {
    initPromise = initDatabase()
      .then(() => {
        isDatabaseReady = true;
      })
      .catch((err) => {
        initPromise = null;
        throw err;
      });
  }
  return initPromise;
}

async function initDatabase(retries = 3) {
  let client;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      client = await pool.connect();
      break;
    } catch (err) {
      console.error(`Tentativa ${attempt}/${retries} de conectar ao Neon PostgreSQL falhou:`, err);
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  if (!client) return;
  try {
    console.log("Conectado ao Neon PostgreSQL. Verificando esquemas e tabelas...");

    // 1. Criar tabelas se não existirem
    await client.query(`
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
        phone TEXT DEFAULT '',
        city TEXT NOT NULL,
        cadastur TEXT DEFAULT '',
        pix_key TEXT DEFAULT '',
        languages TEXT DEFAULT '',
        specialties TEXT DEFAULT '',
        experience TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        confirmed_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      ALTER TABLE guide_applications ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
      ALTER TABLE guide_applications ADD COLUMN IF NOT EXISTS cadastur TEXT DEFAULT '';
      ALTER TABLE guide_applications ADD COLUMN IF NOT EXISTS pix_key TEXT DEFAULT '';
      ALTER TABLE guide_applications ADD COLUMN IF NOT EXISTS languages TEXT DEFAULT '';
      ALTER TABLE guide_applications ADD COLUMN IF NOT EXISTS specialties TEXT DEFAULT '';
      ALTER TABLE guide_applications ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMP WITH TIME ZONE;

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
        text_body TEXT,
        html_body TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      ALTER TABLE email_logs ADD COLUMN IF NOT EXISTS text_body TEXT;
      ALTER TABLE email_logs ADD COLUMN IF NOT EXISTS html_body TEXT;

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
        subtitle TEXT,
        hero_image_url TEXT,
        content_json TEXT NOT NULL DEFAULT '{}',
        is_published INTEGER NOT NULL DEFAULT 1,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 2. Criar índices para otimização de consultas
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_tours_guide_id ON tours(guide_id);
      CREATE INDEX IF NOT EXISTS idx_reviews_tour_id ON reviews(tour_id);
      CREATE INDEX IF NOT EXISTS idx_bookings_tour_id ON bookings(tour_id);
      CREATE INDEX IF NOT EXISTS idx_bookings_traveler_id ON bookings(traveler_id);
      CREATE INDEX IF NOT EXISTS idx_messages_participants ON messages(sender_id, receiver_id);
      CREATE INDEX IF NOT EXISTS idx_messages_receiver_unread ON messages(receiver_id, is_read);
      CREATE INDEX IF NOT EXISTS idx_messages_tour_id ON messages(tour_id);
      CREATE INDEX IF NOT EXISTS idx_uploaded_media_filename ON uploaded_media(filename);
      CREATE INDEX IF NOT EXISTS idx_email_logs_user_id ON email_logs(user_id);
      CREATE INDEX IF NOT EXISTS idx_email_recipients_email ON email_recipients(email);
      CREATE INDEX IF NOT EXISTS idx_site_pages_slug ON site_pages(slug);
    `);

    // Limpar mensagens inválidas de usuário para si mesmo caso existam
    await client.query(`DELETE FROM messages WHERE sender_id = receiver_id;`);

    // 3. Garantir configuração padrão SMTP (porta 587 STARTTLS) caso não exista ou ainda esteja com padrão legado sem senha
    await client.query(
      `INSERT INTO smtp_settings (id, smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass, smtp_from, is_enabled)
       VALUES (1, 'smtp.gmail.com', 587, 0, 'lucasdias20032002@gmail.com', '', 'travelSguide <lucasdias20032002@gmail.com>', 1)
       ON CONFLICT (id) DO NOTHING`
    );
    await client.query(
      `UPDATE smtp_settings
       SET smtp_host = 'smtp.gmail.com',
           smtp_port = 587,
           smtp_secure = 0,
           smtp_user = 'lucasdias20032002@gmail.com',
           smtp_from = 'travelSguide <lucasdias20032002@gmail.com>',
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 1
         AND smtp_user = 'contato.softdesk@gmail.com'
         AND COALESCE(smtp_pass, '') = ''`
    );

    const existingAdminRecipients = await client.query(
      `SELECT 1 FROM email_recipients WHERE recipient_type = 'admin' LIMIT 1`
    );
    if (existingAdminRecipients.rows.length === 0) {
      await client.query(
        `INSERT INTO email_recipients (name, email, recipient_type, notes, is_active)
         VALUES ($1, $2, 'admin', $3, 1)
         ON CONFLICT (email) DO NOTHING`,
        [
          "Lucas Dias (Confirmações de Compra)",
          "lucasdias20032002@gmail.com",
          "Recebe notificações automáticas mediante confirmação de compra",
        ]
      );
    }

    // 4. Garantir usuário Admin
    const adminEmail = "admin@travelsguide.com.br";
    const existingAdmin = await client.query("SELECT * FROM users WHERE email = $1", [adminEmail]);
    if (existingAdmin.rows.length === 0) {
      await client.query(
        "INSERT INTO users (name, email, password, role, pix_key) VALUES ($1, $2, $3, $4, $5)",
        ["Admin", adminEmail, "admin123", "admin", "10907241956"]
      );
      console.log("Admin padrão criado no Neon.");
    }

    // 4. Garantir Guia e Passeios Iniciais
    const guideEmail = "guia@exemplo.com";
    let guideId: number;
    const existingGuide = await client.query("SELECT * FROM users WHERE email = $1", [guideEmail]);
    if (existingGuide.rows.length === 0) {
      const guideRes = await client.query(
        `INSERT INTO users (name, email, password, role, pix_key, is_verified, verification_status, bio, city, phone, cadastur, languages, specialties)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
        [
          "João Silva",
          guideEmail,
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
          "Histórico, Trilhas, Gastronomia"
        ]
      );
      guideId = guideRes.rows[0].id;
      console.log("Guia padrão criado no Neon:", guideId);
    } else {
      guideId = existingGuide.rows[0].id;
    }

    // 5. Garantir passeios iniciais se a tabela tours estiver vazia
    const tourCount = await client.query("SELECT COUNT(*) as c FROM tours");
    if (parseInt(tourCount.rows[0].c, 10) === 0) {
      await client.query(`
        INSERT INTO tours (guide_id, title, description, price, location, address, lat, lng, available_dates, image_url)
        VALUES 
        ($1, 'Tour Histórico no Rio', 'Explore as belezas do centro histórico do Rio de Janeiro com um guia local credenciado.', 150.00, 'Rio de Janeiro, RJ', 'Praça XV de Novembro, s/n - Centro Histórico, Rio de Janeiro - RJ, 20010-010', -22.9035, -43.1729, '2026-02-25,2026-02-26,2026-02-27,2026-02-28', '/uploads/rio_cristo_vista.jpg,/uploads/rio_paco_cidade.jpg,/uploads/rio_baia_montanhas.jpg'),
        ($1, 'Trilha da Pedra do Baú', 'Uma aventura incrível nas montanhas de São Bento do Sapucaí com vista deslumbrante.', 220.00, 'São Bento do Sapucaí, SP', 'Estrada da Pedra do Baú, s/n - Bairro do Paiol Grande, São Bento do Sapucaí - SP, 12490-000', -22.6826, -45.6592, '2026-02-25,2026-02-27,2026-03-01', '/uploads/pedra_bau_pico.jpg,/uploads/trilha_montanha.jpg,/uploads/serra_por_do_sol.jpg'),
        ($1, 'Gastronomia em Salvador', 'Descubra os melhores sabores e histórias da culinária baiana no Pelourinho e Mercado Modelo.', 180.00, 'Salvador, BA', 'Largo do Pelourinho, s/n - Pelourinho, Salvador - BA, 40026-280', -12.9714, -38.5080, '2026-02-26,2026-02-28', '/uploads/salvador_pelourinho.jpg,/uploads/salvador_baia_elevador.jpg,/uploads/culinaria_baiana.jpg'),
        ($1, 'Tour Histórico em Florianópolis', 'Explore as belezas e histórias do centro histórico da Ilha da Magia, Mercado Público e Praça XV com um guia local.', 150.00, 'Florianópolis, SC', 'Praça XV de Novembro, Centro Histórico, Florianópolis - SC, 88010-400', -27.5973, -48.5496, '2026-02-25,2026-02-26,2026-02-27,2026-02-28,2026-03-01,2026-03-02', '/uploads/florianopolis_centro_historico.jpg,/uploads/florianopolis_ponte_hercilio.jpg,/uploads/mercado_publico_arquitetura.jpg,/uploads/praia_aguas_cristalinas.jpg')
      `, [guideId]);
      console.log("Passeios iniciais cadastrados no Neon.");
    }

    // 6. Garantir avaliações iniciais se a tabela reviews estiver vazia
    const revCount = await client.query("SELECT COUNT(*) as c FROM reviews");
    if (parseInt(revCount.rows[0].c, 10) === 0) {
      const firstTour = await client.query("SELECT id FROM tours ORDER BY id ASC LIMIT 1");
      const tourId = firstTour.rows.length > 0 ? firstTour.rows[0].id : 1;
      await client.query(`
        INSERT INTO reviews (tour_id, traveler_id, rating, comment, traveler_name, traveler_avatar, created_at)
        VALUES 
        ($1, NULL, 5, 'Experiência sensacional! O guia João explicou a história com muita paixão e simpatia. Super recomendo!', 'Camila Martins', '/uploads/avatar_camila.jpg', NOW() - INTERVAL '2 days'),
        ($1, NULL, 5, 'Passeio imperdível. Ponto de encontro bem fácil pelo mapa e tudo muito pontual e seguro!', 'Rafael Nogueira', '/uploads/avatar_rafael.jpg', NOW() - INTERVAL '4 days'),
        ($1, NULL, 4, 'Muito bom conhecer os detalhes do patrimônio histórico local e a culinária colonial. Vale muito a pena!', 'Fernanda Souza', '/uploads/avatar_fernanda.jpg', NOW() - INTERVAL '6 days')
      `, [tourId]);
    }

    // 6.5 Garantir páginas institucionais padrão (Home, Sobre, Ajuda, Termos, Privacidade)
    const defaultPages = [
      {
        slug: "home",
        title: "Visite lugares com guias locais",
        subtitle:
          "Experiências autênticas, roteiros personalizados e a segurança\nde explorar novos destinos com quem realmente conhece\ncada canto.",
        hero_image_url: "/uploads/hero_home_travel.jpg",
        content_json: JSON.stringify({
          hero_title_1: "Visite lugares com",
          hero_title_highlight: "guias locais",
          hero_subtitle:
            "Experiências autênticas, roteiros personalizados e a segurança\nde explorar novos destinos com quem realmente conhece\ncada canto.",
          hero_explore_btn: "Explorar Passeios",
          hero_guide_btn: "Seja um Guia",
          pillars: [
            {
              title: "Pagamentos Seguros",
              description: "Seu dinheiro fica protegido na plataforma até o passeio ser concluído."
            },
            {
              title: "Guias Verificados",
              description: "Todos os nossos guias passam por validação de documentos e experiência."
            },
            {
              title: "Reserva Fácil",
              description: "Escolha a data, adicione acompanhantes e receba seu voucher na hora."
            }
          ]
        }),
      },
      {
        slug: "about",
        title: "Sobre Nós",
        subtitle: "Transformando a forma como viajantes descobrem destinos e se conectam com guias locais.",
        hero_image_url: "/uploads/florianopolis_centro_historico.jpg",
        content_json: JSON.stringify({
          lead: "Nossa empresa nasceu com o propósito de transformar a forma como viajantes descobrem destinos e se conectam com guias locais em Santa Catarina.",
          paragraphs: [
            "Acreditamos que cada viagem deve ser uma experiência autêntica, segura e personalizada, aproximando pessoas e culturas de maneira simples e acessível. Criamos uma plataforma moderna que facilita o encontro entre quem deseja explorar e quem conhece profundamente cada detalhe da região."
          ],
          highlight: "O projeto foi desenvolvido pela SoftDesk, empresa especializada em soluções tecnológicas inovadoras e escaláveis. Com foco em performance, segurança e experiência do usuário, a SoftDesk aplicou as melhores práticas de desenvolvimento para garantir uma plataforma confiável e preparada para crescer.",
          closing_paragraphs: [
            "Nosso compromisso é valorizar o turismo local, fortalecer guias independentes e oferecer aos viajantes experiências únicas e memoráveis. Trabalhamos para criar um ambiente transparente, com avaliações reais, pagamentos seguros e comunicação facilitada.",
            "Mais do que um aplicativo, somos um ecossistema que impulsiona a economia regional e promove conexões genuínas. Começamos em Santa Catarina, mas nossa visão é expandir para novos destinos, levando nossa proposta de turismo inteligente para todo o Brasil e, futuramente, para o mundo."
          ],
          closing_cta: "Estamos apenas no começo de uma jornada que une tecnologia, turismo e pessoas. E convidamos você a fazer parte dela."
        }),
      },
      {
        slug: "help",
        title: "Central de Ajuda",
        subtitle: "Como podemos ajudar você hoje?",
        hero_image_url: "",
        content_json: JSON.stringify({
          whatsapp: "(48) 99659-7742",
          whatsapp_url: "https://wa.me/5548996597742",
          whatsapp_note: "* Apenas WhatsApp",
          email: "contato.softdesk@gmail.com",
          banner_title: "Ainda tem dúvidas?",
          banner_description: "Nossa equipe está pronta para ajudar você a ter a melhor experiência possível em Santa Catarina.",
          faqs: [
            {
              question: "Como funciona o pagamento via Pix?",
              answer: "Após escolher data, horário e acompanhantes, você realiza o pagamento via Pix e envia o comprovante na reserva para liberação segura ao guia."
            },
            {
              question: "Como falar com o guia antes do passeio?",
              answer: "Use o chat em tempo real disponível na página do passeio ou no menu superior após entrar na sua conta."
            }
          ]
        }),
      },
      {
        slug: "terms",
        title: "Termos de Uso",
        subtitle: "Regras e condições gerais de utilização da travelSguide.",
        hero_image_url: "",
        content_json: JSON.stringify({
          last_updated: "24 de fevereiro de 2026",
          sections: [
            { title: "1. Aceitação dos Termos", body: "Ao acessar e usar a plataforma travelSguide, você concorda em cumprir e estar vinculado a estes Termos de Uso. Se você não concordar com qualquer parte destes termos, não deverá utilizar nossos serviços." },
            { title: "2. Descrição do Serviço", body: "A travelSguide é uma plataforma que conecta viajantes a guias de turismo locais em Santa Catarina. Facilitamos a reserva de passeios e experiências, mas não somos os prestadores diretos dos serviços de guia." },
            { title: "3. Responsabilidades do Usuário", body: "Os usuários são responsáveis por fornecer informações precisas em seus perfis e reservas. Viajantes devem respeitar as orientações dos guias e as leis locais durante os passeios." },
            { title: "4. Pagamentos e Cancelamentos", body: "Os pagamentos são processados de forma segura. O valor pago pelo viajante é retido pela plataforma e liberado ao guia somente após a realização do passeio ou autorização do viajante, garantindo segurança para ambas as partes." },
            { title: "5. Propriedade Intelectual", body: "Todo o conteúdo da plataforma, incluindo design, textos e marcas, é de propriedade da travelSguide ou de seus licenciadores, sendo protegido por leis de direitos autorais." }
          ]
        }),
      },
      {
        slug: "privacy",
        title: "Política de Privacidade",
        subtitle: "Transparência sobre coleta, uso e proteção de dados.",
        hero_image_url: "",
        content_json: JSON.stringify({
          last_updated: "24 de fevereiro de 2026",
          sections: [
            { title: "1. Coleta de Informações", body: "Coletamos informações que você nos fornece diretamente, como nome, e-mail e dados de perfil, além de informações sobre suas reservas e interações na plataforma." },
            { title: "2. Uso dos Dados", body: "Seus dados são utilizados para processar reservas, personalizar sua experiência, garantir a segurança da plataforma e enviar comunicações importantes sobre seus passeios." },
            { title: "3. Compartilhamento de Informações", body: "Compartilhamos informações necessárias entre viajantes e guias para a realização dos passeios. Não vendemos seus dados pessoais a terceiros." },
            { title: "4. Segurança", body: "Implementamos medidas de segurança técnicas e organizacionais para proteger seus dados contra acesso não autorizado ou perda." }
          ]
        }),
      },
    ];

    for (const pg of defaultPages) {
      await client.query(
        `INSERT INTO site_pages (slug, title, subtitle, hero_image_url, content_json, is_published)
         VALUES ($1, $2, $3, $4, $5, 1)
         ON CONFLICT (slug) DO NOTHING`,
        [pg.slug, pg.title, pg.subtitle, pg.hero_image_url, pg.content_json]
      );
    }

    // 6.6 Garantir que todas as imagens padrão em public/uploads (ou dist/uploads) estejam registradas em uploaded_media
    const existingMediaRows = await client.query("SELECT filename FROM uploaded_media");
    const existingMediaSet = new Set(existingMediaRows.rows.map((r: any) => String(r.filename)));
    const mediaSeedDirs = [
      path.join(projectRoot, "public", "uploads"),
      path.join(projectRoot, "dist", "uploads"),
    ];
    for (const dir of mediaSeedDirs) {
      if (fs.existsSync(dir)) {
        const files = fs.readdirSync(dir);
        for (const fname of files) {
          if (!/\.(png|jpe?g|webp|gif)$/i.test(fname)) continue;
          if (existingMediaSet.has(fname)) continue;
          try {
            const buf = fs.readFileSync(path.join(dir, fname));
            const ext = path.extname(fname).toLowerCase();
            const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : "image/jpeg";
            await client.query(
              `INSERT INTO uploaded_media (filename, mime_type, data, size_bytes)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (filename) DO NOTHING`,
              [fname, mime, buf, buf.length]
            );
          } catch (mediaErr) {
            console.warn("Aviso ao registrar mídia padrão no banco:", fname, mediaErr);
          }
        }
        break;
      }
    }

    // 6.7 Migrar eventuais URLs antigas quebradas do Unsplash para URLs persistidas em /uploads
    await client.query(`
      UPDATE site_pages
      SET hero_image_url = '/uploads/hero_home_travel.jpg'
      WHERE hero_image_url LIKE '%photo-1502923466035-21b97aeb9ac4%';

      UPDATE site_pages
      SET hero_image_url = '/uploads/florianopolis_centro_historico.jpg'
      WHERE hero_image_url LIKE '%photo-1578002573559-689b0bb4343a%';

      UPDATE tours
      SET image_url = REPLACE(image_url, 'https://images.unsplash.com/photo-1578002573559-689b0bb4343a?q=80&w=1200&auto=format&fit=crop', '/uploads/florianopolis_centro_historico.jpg')
      WHERE image_url LIKE '%photo-1578002573559-689b0bb4343a%';

      UPDATE tours
      SET image_url = REPLACE(image_url, 'https://images.unsplash.com/photo-1599408162165-01a2944579bb?q=80&w=1200&auto=format&fit=crop', '/uploads/salvador_pelourinho.jpg')
      WHERE image_url LIKE '%photo-1599408162165-01a2944579bb%';
    `);

    const homePageRes = await client.query("SELECT title, subtitle, content_json FROM site_pages WHERE slug = 'home' LIMIT 1");
    if (homePageRes.rows.length > 0) {
      const homeRow = homePageRes.rows[0];
      let parsedHome: Record<string, any> = {};
      try {
        parsedHome = homeRow.content_json ? JSON.parse(homeRow.content_json) : {};
      } catch {
        parsedHome = {};
      }
      const targetHomeSubtitle =
        "Experiências autênticas, roteiros personalizados e a segurança\nde explorar novos destinos com quem realmente conhece\ncada canto.";
      const needsTitleMigration =
        String(homeRow.title || "").includes("Descubra o mundo") ||
        String(homeRow.title || "").includes("guias locas") ||
        String(parsedHome.hero_title_1 || "").includes("Descubra o mundo") ||
        String(parsedHome.hero_title_highlight || "").includes("guias locas");
      const needsSubtitleMigration =
        String(homeRow.subtitle || "") !== targetHomeSubtitle ||
        String(parsedHome.hero_subtitle || "") !== targetHomeSubtitle;

      if (needsTitleMigration || needsSubtitleMigration) {
        parsedHome.hero_title_1 = "Visite lugares com";
        parsedHome.hero_title_highlight = "guias locais";
        parsedHome.hero_subtitle = targetHomeSubtitle;
        await client.query(
          `UPDATE site_pages
           SET title = $1, subtitle = $2, content_json = $3, updated_at = CURRENT_TIMESTAMP
           WHERE slug = 'home'`,
          ["Visite lugares com guias locais", targetHomeSubtitle, JSON.stringify(parsedHome)]
        );
      }
    }

    // 7. Atualizar as sequências dos IDs no Postgres para garantir auto-incremento contínuo
    await client.query(`
      SELECT setval(pg_get_serial_sequence('users', 'id'), COALESCE((SELECT MAX(id) FROM users), 1), true);
      SELECT setval(pg_get_serial_sequence('tours', 'id'), COALESCE((SELECT MAX(id) FROM tours), 1), true);
      SELECT setval(pg_get_serial_sequence('bookings', 'id'), COALESCE((SELECT MAX(id) FROM bookings), 1), true);
      SELECT setval(pg_get_serial_sequence('reviews', 'id'), COALESCE((SELECT MAX(id) FROM reviews), 1), true);
      SELECT setval(pg_get_serial_sequence('messages', 'id'), COALESCE((SELECT MAX(id) FROM messages), 1), true);
      SELECT setval(pg_get_serial_sequence('uploaded_media', 'id'), COALESCE((SELECT MAX(id) FROM uploaded_media), 1), true);
      SELECT setval(pg_get_serial_sequence('guide_applications', 'id'), COALESCE((SELECT MAX(id) FROM guide_applications), 1), true);
      SELECT setval(pg_get_serial_sequence('email_logs', 'id'), COALESCE((SELECT MAX(id) FROM email_logs), 1), true);
      SELECT setval(pg_get_serial_sequence('email_recipients', 'id'), COALESCE((SELECT MAX(id) FROM email_recipients), 1), true);
      SELECT setval(pg_get_serial_sequence('site_pages', 'id'), COALESCE((SELECT MAX(id) FROM site_pages), 1), true);
    `);

    console.log("Banco de dados Neon PostgreSQL inicializado e sincronizado com sucesso!");
  } catch (error) {
    console.error("Erro ao inicializar banco Neon PostgreSQL:", error);
  } finally {
    client.release();
  }
}

async function createApp(options?: { deferDbWarmup?: boolean }) {
  // Warm up Neon PostgreSQL schema/seed without blocking HTTP server port binding (Cloud Run startup probe)
  if (!options?.deferDbWarmup) {
    void ensureDatabaseInitialized().catch((err) => {
      console.error("Aviso: falha na inicialização inicial do banco Neon:", err);
    });
  }

  const app = express();
  app.set("trust proxy", 1);

  // Static uploads directory & Network DB media serving (read-only safe on Vercel)
  const uploadsDir = isVercel ? path.join("/tmp", "uploads") : path.join(projectRoot, "uploads");
  const publicUploadsDir = path.join(projectRoot, "public", "uploads");
  const distUploadsDir = path.join(projectRoot, "dist", "uploads");
  try {
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
  } catch (fsErr) {
    console.warn("Aviso: diretório local de uploads indisponível (usando banco Neon):", fsErr);
  }

  app.use("/api", async (req, res, next) => {
    if (req.path === "/health") {
      return next();
    }
    try {
      await ensureDatabaseInitialized();
      next();
    } catch (err) {
      console.error("Falha ao aguardar inicialização do banco Neon:", err);
      res.status(500).json({ error: "Banco de dados indisponível no momento." });
    }
  });

  // Serve persisted media directly from database with local/static fallback
  app.get("/uploads/:filename", async (req, res, next) => {
    const { filename } = req.params;
    try {
      await ensureDatabaseInitialized().catch(() => undefined);
      const result = await pool.query(
        "SELECT mime_type, data FROM uploaded_media WHERE filename = $1",
        [filename]
      );
      if (result.rows.length > 0) {
        const media = result.rows[0];
        res.setHeader("Content-Type", media.mime_type || "image/jpeg");
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        return res.send(media.data);
      }
    } catch (err) {
      console.error("Erro ao servir mídia do banco (tentando fallback estático):", err);
    }
    next();
  });

  app.use("/uploads", express.static(uploadsDir, { maxAge: "365d" }));
  if (fs.existsSync(publicUploadsDir)) {
    app.use("/uploads", express.static(publicUploadsDir, { maxAge: "365d" }));
  }
  if (fs.existsSync(distUploadsDir)) {
    app.use("/uploads", express.static(distUploadsDir, { maxAge: "365d" }));
  }

  app.use(express.json({ limit: "25mb" }));
  app.use(express.urlencoded({ limit: "25mb", extended: true }));

  app.get("/healthz", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  // Network/embedded database health endpoint (never blocks Cloud Run startup/liveness probes)
  app.get("/api/health", async (_req, res) => {
    try {
      await Promise.race([
        ensureDatabaseInitialized(),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
      const smtpCfg = await getEffectiveSmtpConfig().catch(() => null);
      res.status(200).json({
        status: "ok",
        database: isDatabaseConfigured ? "neon-postgresql" : "sqlite-fallback",
        db_ready: isDatabaseReady,
        persistence: isDatabaseConfigured ? "network" : "local",
        runtime: isVercel ? "vercel-serverless" : "node-server",
        smtp_configured: Boolean(smtpCfg?.pass),
        smtp_enabled: Boolean(smtpCfg?.is_enabled),
        smtp_host: smtpCfg?.host || "smtp.gmail.com",
        smtp_port: smtpCfg?.port || 587,
        smtp_source: smtpCfg?.password_source || "none",
        server_time: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Database health check warning:", error);
      res.status(200).json({
        status: "ok",
        database: isDatabaseConfigured ? "neon-postgresql" : "sqlite-fallback",
        db_ready: false,
        runtime: isVercel ? "vercel-serverless" : "node-server",
        server_time: new Date().toISOString(),
      });
    }
  });

  // API Routes (users routes defined right after auth helpers below)
  const SAFE_USER_RETURNING = `id, name, email, role, pix_key, is_verified, verification_status, verification_docs, provider, avatar, bio, city, phone, cadastur, languages, specialties, created_at`;

  const AUTH_SECRET =
    (process.env.AUTH_SECRET || process.env.SESSION_SECRET || "").trim() ||
    (connectionString
      ? crypto.createHmac("sha256", "travelsguide-session-key-v1").update(connectionString).digest("hex")
      : crypto.randomBytes(32).toString("hex"));
  const ALLOWED_RECIPIENT_TYPES = new Set(["traveler", "guide", "admin", "partner", "general"]);

  const signAuthToken = (user: { id: number; email: string; role: string }) => {
    const payloadObj = {
      id: Number(user.id),
      email: String(user.email),
      role: String(user.role),
      exp: Date.now() + 24 * 60 * 60 * 1000,
    };
    const payloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
    const sig = crypto.createHmac("sha256", AUTH_SECRET).update(payloadB64).digest("base64url");
    return `${payloadB64}.${sig}`;
  };

  const verifyAuthToken = (token: string | undefined | null) => {
    if (!token || typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [payloadB64, sig] = parts;
    const expectedSig = crypto.createHmac("sha256", AUTH_SECRET).update(payloadB64).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    try {
      const decoded = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
      if (!decoded || typeof decoded.exp !== "number" || Date.now() > decoded.exp) {
        return null;
      }
      return decoded as { id: number; email: string; role: string; exp: number };
    } catch {
      return null;
    }
  };

  const SESSION_COOKIE_NAME = "travelsguide_session";

  const parseCookies = (cookieHeader: string | undefined): Record<string, string> => {
    const out: Record<string, string> = {};
    if (!cookieHeader || typeof cookieHeader !== "string") return out;
    for (const part of cookieHeader.split(";")) {
      const eqIdx = part.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = part.slice(0, eqIdx).trim();
      const rawVal = part.slice(eqIdx + 1).trim();
      try {
        out[key] = decodeURIComponent(rawVal);
      } catch {
        out[key] = rawVal;
      }
    }
    return out;
  };

  const isHttpsRequest = (req: express.Request) => {
    const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
    return Boolean(req.secure || forwardedProto === "https" || process.env.NODE_ENV === "production" || isVercel);
  };

  const setSessionCookie = (req: express.Request, res: express.Response, token: string) => {
    const https = isHttpsRequest(req);
    const parts = [
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
      "Path=/",
      "HttpOnly",
      "Max-Age=86400",
      https ? "SameSite=None" : "SameSite=Lax",
    ];
    if (https) {
      parts.push("Secure");
      parts.push("Partitioned");
    }
    res.setHeader("Set-Cookie", parts.join("; "));
  };

  const clearSessionCookie = (req: express.Request, res: express.Response) => {
    const https = isHttpsRequest(req);
    const parts = [
      `${SESSION_COOKIE_NAME}=`,
      "Path=/",
      "HttpOnly",
      "Max-Age=0",
      "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
      https ? "SameSite=None" : "SameSite=Lax",
    ];
    if (https) {
      parts.push("Secure");
      parts.push("Partitioned");
    }
    res.setHeader("Set-Cookie", parts.join("; "));
  };

  const hasValidSameOriginOrCsrfHeader = (req: express.Request) => {
    const xRequestedWith = String(req.headers["x-requested-with"] || "").trim();
    if (xRequestedWith) return true;
    const originHeader = String(req.headers.origin || "").trim();
    const expectedHost = String(req.headers["x-forwarded-host"] || req.headers.host || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    if (originHeader && expectedHost) {
      try {
        return new URL(originHeader).host.toLowerCase() === expectedHost;
      } catch {
        return false;
      }
    }
    return false;
  };

  const getAuthenticatedUserFromReq = (req: express.Request) => {
    const authHeader = req.headers.authorization || "";
    const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    if (bearerToken) {
      return verifyAuthToken(bearerToken);
    }
    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME];
    if (!cookieToken) return null;
    const isMutating = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method.toUpperCase());
    if (isMutating && !hasValidSameOriginOrCsrfHeader(req)) {
      return null;
    }
    return verifyAuthToken(cookieToken);
  };

  const requireAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const verified = getAuthenticatedUserFromReq(req);
    if (!verified) {
      return res.status(401).json({ error: "Sessão não autenticada. Faça login para continuar." });
    }
    (req as any).authUser = verified;
    next();
  };

  const requireAdmin = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const verified = getAuthenticatedUserFromReq(req);
    if (!verified || verified.role !== "admin") {
      return res.status(401).json({ error: "Sessão administrativa não autenticada. Confirme sua senha de administrador." });
    }
    (req as any).adminUser = verified;
    next();
  };

  // --- Restricted Admin Access Gate Helpers (scrypt + constant-time + HMAC) ---
  const gateAttempts = new Map<string, { count: number; resetAt: number }>();

  const getClientIp = (req: express.Request) => {
    const forwarded = (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim();
    return forwarded || req.ip || "unknown";
  };

  const isGateRateLimited = (ip: string) => {
    const now = Date.now();
    const record = gateAttempts.get(ip);
    if (!record) return false;
    if (now > record.resetAt) {
      gateAttempts.delete(ip);
      return false;
    }
    return record.count >= 8;
  };

  const recordGateFailure = (ip: string) => {
    const now = Date.now();
    const record = gateAttempts.get(ip);
    if (!record || now > record.resetAt) {
      gateAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    } else {
      record.count += 1;
    }
  };

  const hashPasscodeScrypt = (passcode: string) => {
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(passcode, salt, 64, { N: 16384, r: 8, p: 1 }).toString("hex");
    return `${salt}:${derived}`;
  };

  const verifyPasscodeScrypt = (passcode: string, storedHash: string) => {
    const parts = storedHash.split(":");
    if (parts.length !== 2) return false;
    const [salt, hashHex] = parts;
    if (!salt || !hashHex) return false;
    try {
      const derivedBuf = crypto.scryptSync(passcode, salt, 64, { N: 16384, r: 8, p: 1 });
      const storedBuf = Buffer.from(hashHex, "hex");
      return derivedBuf.length === storedBuf.length && crypto.timingSafeEqual(derivedBuf, storedBuf);
    } catch {
      return false;
    }
  };

  const compareSecretConstantTime = (candidate: string, expected: string) => {
    const digestA = crypto.createHash("sha256").update(candidate, "utf8").digest();
    const digestB = crypto.createHash("sha256").update(expected, "utf8").digest();
    return crypto.timingSafeEqual(digestA, digestB);
  };

  const signGateToken = () => {
    const payloadObj = {
      scope: "admin_gate",
      exp: Date.now() + 12 * 60 * 60 * 1000,
    };
    const payloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
    const sig = crypto.createHmac("sha256", AUTH_SECRET).update(payloadB64).digest("base64url");
    return `${payloadB64}.${sig}`;
  };

  const verifyGateToken = (token: string | undefined | null) => {
    if (!token || typeof token !== "string") return false;
    const parts = token.split(".");
    if (parts.length !== 2) return false;
    const [payloadB64, sig] = parts;
    const expectedSig = crypto.createHmac("sha256", AUTH_SECRET).update(payloadB64).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return false;
    }
    try {
      const decoded = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
      return decoded?.scope === "admin_gate" && typeof decoded?.exp === "number" && Date.now() <= decoded.exp;
    } catch {
      return false;
    }
  };

  const isScryptHash = (value: unknown): value is string =>
    typeof value === "string" && /^[0-9a-f]{32}:[0-9a-f]{128}$/i.test(value.trim());

  const verifyUserPassword = (candidate: string, stored: string | null | undefined) => {
    if (!candidate || typeof stored !== "string" || !stored) return false;
    if (isScryptHash(stored)) {
      return verifyPasscodeScrypt(candidate, stored.trim());
    }
    return compareSecretConstantTime(candidate, stored);
  };

  const requireGateToken = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const gateHeader = typeof req.headers["x-admin-gate-token"] === "string" ? req.headers["x-admin-gate-token"].trim() : "";
    if (!verifyGateToken(gateHeader)) {
      return res.status(401).json({
        error: "Desbloqueie primeiro a senha do acesso restrito antes de configurar a conta de administrador.",
      });
    }
    next();
  };

  const stripPasswordField = (row: Record<string, any>) => {
    const { password: _ignored, ...safe } = row;
    return safe;
  };

  const isSafeAvatarUrl = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return true;
    return /^(\/uploads\/[a-zA-Z0-9._-]+|https?:\/\/)/i.test(trimmed);
  };

  app.get("/api/users/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `SELECT id, name, email, role, pix_key, is_verified, verification_status, provider, avatar,
                bio, city, phone, cadastur, languages, specialties, created_at
         FROM users WHERE id = $1`,
        [id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Usuário não encontrado" });
      }
      res.json(result.rows[0]);
    } catch (error) {
      console.error("Erro ao buscar usuário:", error);
      res.status(500).json({ error: "Erro ao buscar usuário" });
    }
  });

  app.put("/api/users/:id", requireAuth, async (req, res) => {
    try {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ error: "Identificador de usuário inválido." });
      }

      const callerToken = (req as any).authUser as { id: number; email: string; role: string };
      if (callerToken.role !== "admin" && Number(callerToken.id) !== userId) {
        return res.status(403).json({ error: "Você não tem permissão para editar este perfil." });
      }

      const {
        name,
        pix_key,
        avatar,
        bio,
        city,
        phone,
        cadastur,
        languages,
        specialties,
        current_password,
        new_password,
      } = req.body || {};

      if (name !== undefined && (typeof name !== "string" || !name.trim())) {
        return res.status(400).json({ error: "O nome não pode ficar em branco." });
      }
      if (avatar !== undefined && (typeof avatar !== "string" || !isSafeAvatarUrl(avatar))) {
        return res.status(400).json({ error: "URL da foto de perfil inválida. Use um envio direto ou link http(s)." });
      }

      const existing = await pool.query("SELECT * FROM users WHERE id = $1", [userId]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Usuário não encontrado" });
      }
      const current = existing.rows[0];

      let nextPassword = current.password;
      if (typeof new_password === "string" && new_password.length > 0) {
        if (new_password.length < 6 || new_password.length > 128) {
          return res.status(400).json({ error: "A nova senha deve ter entre 6 e 128 caracteres." });
        }
        const isAdminOverride = callerToken?.role === "admin";
        if (!isAdminOverride) {
          if (typeof current_password !== "string" || !verifyUserPassword(current_password, current.password)) {
            return res.status(401).json({ error: "Senha atual incorreta." });
          }
        }
        nextPassword = hashPasscodeScrypt(new_password);
      }

      const updated = await pool.query(
        `UPDATE users 
         SET name = $1, pix_key = $2, avatar = $3, bio = $4, city = $5, phone = $6, cadastur = $7, languages = $8, specialties = $9, password = $10
         WHERE id = $11
         RETURNING id, name, email, role, pix_key, is_verified, verification_status, provider, avatar,
                   bio, city, phone, cadastur, languages, specialties, created_at`,
        [
          name !== undefined ? String(name).trim() : current.name,
          pix_key !== undefined ? String(pix_key) : current.pix_key,
          avatar !== undefined ? String(avatar).trim() : current.avatar,
          bio !== undefined ? String(bio) : current.bio,
          city !== undefined ? String(city) : current.city,
          phone !== undefined ? String(phone) : current.phone,
          cadastur !== undefined ? String(cadastur) : current.cadastur,
          languages !== undefined ? String(languages) : current.languages,
          specialties !== undefined ? String(specialties) : current.specialties,
          nextPassword,
          userId,
        ]
      );
      res.json(updated.rows[0]);
    } catch (error) {
      console.error("Erro ao atualizar usuário:", error);
      res.status(500).json({ error: "Erro ao atualizar dados do usuário" });
    }
  });

  const getAdminGateState = async () => {
    const envPasscode = (process.env.ADMIN_ACCESS_PASSCODE || "").trim();
    if (envPasscode) {
      return {
        has_passcode: true,
        source: "env" as const,
        envPasscode,
        dbHash: "",
      };
    }
    try {
      const res = await pool.query("SELECT passcode_hash FROM admin_gate_settings WHERE id = 1");
      const dbHash = (res.rows[0]?.passcode_hash || "").trim();
      if (dbHash) {
        return {
          has_passcode: true,
          source: "database" as const,
          envPasscode: "",
          dbHash,
        };
      }
    } catch {
      // Fallback unclaimed if query fails before init
    }
    return {
      has_passcode: false,
      source: "unclaimed" as const,
      envPasscode: "",
      dbHash: "",
    };
  };

  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const sanitizeHeader = (str: string) => str.replace(/[\r\n]+/g, " ").trim();
  const isValidEmail = (email: string) => /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email);
  const isValidSmtpHost = (host: string) =>
    /^[a-zA-Z0-9.-]{3,253}$/.test(host) &&
    !host.startsWith(".") &&
    !host.endsWith(".") &&
    !/^\d+$/.test(host) &&
    (host.includes(".") || host.toLowerCase() === "localhost");

  const getConfiguredPublicAppUrl = () => {
    const envAppUrl = (process.env.APP_URL || "").trim();
    if (envAppUrl && envAppUrl !== "MY_APP_URL") {
      try {
        return new URL(envAppUrl).origin;
      } catch {
        // Ignore malformed APP_URL
      }
    }
    const vercelProd = (process.env.VERCEL_PROJECT_PRODUCTION_URL || "").trim();
    if (vercelProd) {
      return `https://${vercelProd.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
    }
    const vercelUrl = (process.env.VERCEL_URL || "").trim();
    if (vercelUrl) {
      return `https://${vercelUrl.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
    }
    return "";
  };

  const isAllowedAppOrigin = (origin: string) => {
    try {
      const parsed = new URL(origin);
      const host = parsed.hostname.toLowerCase();
      if (
        parsed.protocol === "https:" &&
        (host === "travelsguide.com.br" ||
          host.endsWith(".travelsguide.com.br") ||
          host.endsWith(".run.app") ||
          host.endsWith(".vercel.app"))
      ) {
        return true;
      }
      if ((parsed.protocol === "http:" || parsed.protocol === "https:") && (host === "localhost" || host === "127.0.0.1")) {
        return true;
      }
      const configured = getConfiguredPublicAppUrl();
      if (configured && parsed.origin === configured) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const resolveAppOrigin = (req: express.Request, requestedOrigin?: unknown) => {
    const envAppUrl = (process.env.APP_URL || "").trim();
    if (envAppUrl && envAppUrl !== "MY_APP_URL") {
      try {
        return new URL(envAppUrl).origin;
      } catch {
        // Fallback below
      }
    }
    if (typeof requestedOrigin === "string" && isAllowedAppOrigin(requestedOrigin)) {
      return new URL(requestedOrigin).origin;
    }
    const protoHeader = (req.headers["x-forwarded-proto"] as string | undefined)?.split(",")[0]?.trim() || req.protocol || "https";
    const hostHeader = (req.headers["x-forwarded-host"] as string | undefined)?.split(",")[0]?.trim() || req.get("host") || "";
    const candidate = `${protoHeader}://${hostHeader}`;
    if (isAllowedAppOrigin(candidate)) {
      return new URL(candidate).origin;
    }
    const vercelPublicUrl = getConfiguredPublicAppUrl();
    if (vercelPublicUrl) {
      return vercelPublicUrl;
    }
    return "http://localhost:3000";
  };

  const signOAuthState = (payload: { role: string; redirectUri: string; origin: string }) => {
    const stateObj = {
      nonce: crypto.randomBytes(16).toString("hex"),
      role: payload.role === "guide" ? "guide" : "traveler",
      redirectUri: payload.redirectUri,
      origin: payload.origin,
      exp: Date.now() + 10 * 60 * 1000,
    };
    const payloadB64 = Buffer.from(JSON.stringify(stateObj)).toString("base64url");
    const sig = crypto.createHmac("sha256", AUTH_SECRET).update(payloadB64).digest("base64url");
    return `${payloadB64}.${sig}`;
  };

  const verifyOAuthState = (state: unknown) => {
    if (!state || typeof state !== "string") return null;
    const parts = state.split(".");
    if (parts.length !== 2) return null;
    const [payloadB64, sig] = parts;
    const expectedSig = crypto.createHmac("sha256", AUTH_SECRET).update(payloadB64).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    try {
      const decoded = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
      if (!decoded || typeof decoded.exp !== "number" || Date.now() > decoded.exp) {
        return null;
      }
      return decoded as { nonce: string; role: "traveler" | "guide"; redirectUri: string; origin: string; exp: number };
    } catch {
      return null;
    }
  };

  const serializeScriptJson = (data: unknown) =>
    JSON.stringify(data)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026");

  const resolveEmailBaseUrl = (req?: express.Request) => {
    if (req) {
      const origin = resolveAppOrigin(req);
      if (origin && !origin.startsWith("http://localhost:3000")) {
        return origin.replace(/\/+$/, "");
      }
      const configured = getConfiguredPublicAppUrl();
      if (configured) {
        return configured.replace(/\/+$/, "");
      }
      if (origin) {
        return origin.replace(/\/+$/, "");
      }
    }
    return (getConfiguredPublicAppUrl() || "https://travelsguide.com.br").replace(/\/+$/, "");
  };

  const signGuideApprovalToken = (payload: {
    applicationId?: number | null;
    userId?: number | null;
    email: string;
  }) => {
    const cleanEmail = String(payload.email || "").trim().toLowerCase();
    const tokenObj = {
      scope: "guide_approval",
      applicationId: payload.applicationId && Number(payload.applicationId) > 0 ? Number(payload.applicationId) : null,
      userId: payload.userId && Number(payload.userId) > 0 ? Number(payload.userId) : null,
      email: cleanEmail,
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    };
    const payloadB64 = Buffer.from(JSON.stringify(tokenObj)).toString("base64url");
    const sig = crypto.createHmac("sha256", AUTH_SECRET).update(payloadB64).digest("base64url");
    return `${payloadB64}.${sig}`;
  };

  const verifyGuideApprovalToken = (token: unknown) => {
    if (!token || typeof token !== "string") return null;
    const parts = token.trim().split(".");
    if (parts.length !== 2) return null;
    const [payloadB64, sig] = parts;
    const expectedSig = crypto.createHmac("sha256", AUTH_SECRET).update(payloadB64).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    try {
      const decoded = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
      if (
        !decoded ||
        decoded.scope !== "guide_approval" ||
        typeof decoded.email !== "string" ||
        !isValidEmail(decoded.email) ||
        typeof decoded.exp !== "number" ||
        Date.now() > decoded.exp
      ) {
        return null;
      }
      return decoded as {
        scope: "guide_approval";
        applicationId: number | null;
        userId: number | null;
        email: string;
        exp: number;
      };
    } catch {
      return null;
    }
  };

  interface EffectiveSmtpConfig {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
    from: string;
    is_enabled: boolean;
    password_source: "database" | "env" | "none";
    updated_at: string | null;
  }

  const readEnvFallbackMap = (): Record<string, string> => {
    const merged: Record<string, string> = {};
    for (const relPath of ["python_backend/.env", ".env"]) {
      try {
        const fullPath = path.join(projectRoot, relPath);
        if (fs.existsSync(fullPath)) {
          const parsed = dotenv.parse(fs.readFileSync(fullPath, "utf8"));
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === "string" && v.trim() !== "") {
              merged[k] = v;
            }
          }
        }
      } catch {
        // Ignore unreadable optional .env files
      }
    }
    return merged;
  };

  const normalizeSmtpPassword = (rawPass: string, host: string): string => {
    const trimmed = rawPass.trim();
    if (host.toLowerCase().includes("gmail")) {
      const compact = trimmed.replace(/[\s-]+/g, "");
      if (/^[a-z0-9]{16}$/i.test(compact)) {
        return compact;
      }
    }
    return rawPass;
  };

  const getEffectiveSmtpConfig = async (): Promise<EffectiveSmtpConfig> => {
    let row: any = null;
    try {
      const res = await pool.query("SELECT * FROM smtp_settings WHERE id = 1");
      row = res.rows[0] || null;
    } catch {
      row = null;
    }

    const parseValidSmtpPort = (raw: unknown): number => {
      const n = Number(String(raw ?? "").trim());
      return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : 0;
    };
    const isPlaceholderValue = (val: string): boolean => {
      const lower = val.trim().toLowerCase();
      return !lower || lower.includes("seu-email@") || lower === "my_smtp_pass" || lower === "changeme";
    };

    const fileEnv = readEnvFallbackMap();
    const rawRuntimeHost = (process.env.SMTP_HOST || "").trim();
    const rawRuntimePort = (process.env.SMTP_PORT || "").trim();
    const runtimeEnvHost = isValidSmtpHost(rawRuntimeHost)
      ? rawRuntimeHost
      : isValidSmtpHost(rawRuntimePort)
        ? rawRuntimePort
        : "";
    const runtimeEnvPort =
      parseValidSmtpPort(rawRuntimePort) ||
      (!isValidSmtpHost(rawRuntimeHost) ? parseValidSmtpPort(rawRuntimeHost) : 0);

    const rawRuntimeUser = (process.env.SMTP_USER || "").trim();
    const runtimeEnvUser = !isPlaceholderValue(rawRuntimeUser) && rawRuntimeUser.includes("@") ? rawRuntimeUser : "";
    const rawRuntimePass = (process.env.SMTP_PASS || "").trim();
    const runtimeEnvPass = !isPlaceholderValue(rawRuntimePass) ? process.env.SMTP_PASS || "" : "";
    const rawRuntimeFrom = (process.env.SMTP_FROM || "").trim();
    const runtimeEnvFrom = !isPlaceholderValue(rawRuntimeFrom) && rawRuntimeFrom.includes("@") ? rawRuntimeFrom : "";

    const rawFileHost = (fileEnv.SMTP_HOST || "").trim();
    const fileEnvHost = isValidSmtpHost(rawFileHost) ? rawFileHost : "";
    const fileEnvPort = parseValidSmtpPort(fileEnv.SMTP_PORT);
    const rawFileUser = (fileEnv.SMTP_USER || "").trim();
    const fileEnvUser = !isPlaceholderValue(rawFileUser) && rawFileUser.includes("@") ? rawFileUser : "";
    const rawFilePass = (fileEnv.SMTP_PASS || "").trim();
    const fileEnvPass = !isPlaceholderValue(rawFilePass) ? fileEnv.SMTP_PASS || "" : "";
    const rawFileFrom = (fileEnv.SMTP_FROM || "").trim();
    const fileEnvFrom = !isPlaceholderValue(rawFileFrom) && rawFileFrom.includes("@") ? rawFileFrom : "";

    const explicitEnvHost = runtimeEnvHost || fileEnvHost;
    const explicitEnvPort = runtimeEnvPort || fileEnvPort;
    const explicitEnvUser = runtimeEnvUser || fileEnvUser;
    const envPass = runtimeEnvPass || fileEnvPass;
    const explicitEnvFrom = runtimeEnvFrom || fileEnvFrom;

    const rawDbHost = (row?.smtp_host || "").trim();
    const dbHost = isValidSmtpHost(rawDbHost) ? rawDbHost : "";
    const rawDbUser = (row?.smtp_user || "").trim();
    const dbUser = !isPlaceholderValue(rawDbUser) && rawDbUser.includes("@") ? rawDbUser : "";
    const dbPass = row?.smtp_pass || "";
    const rawDbFrom = (row?.smtp_from || "").trim();
    const dbFrom = !isPlaceholderValue(rawDbFrom) && rawDbFrom.includes("@") ? rawDbFrom : "";

    const usingRuntimeEnv = Boolean(runtimeEnvPass);
    const usingEnvCredentials = usingRuntimeEnv || (!dbPass && Boolean(envPass));
    const host = (usingEnvCredentials && explicitEnvHost) || dbHost || explicitEnvHost || "smtp.gmail.com";
    const dbPort = parseValidSmtpPort(row?.smtp_port);
    const port =
      usingEnvCredentials && explicitEnvPort
        ? explicitEnvPort
        : dbPort || explicitEnvPort || 587;
    const secure =
      port === 465
        ? true
        : port === 587
          ? false
          : row
            ? Boolean(Number(row.smtp_secure))
            : false;
    const user = (usingEnvCredentials && explicitEnvUser) || dbUser || explicitEnvUser || "lucasdias20032002@gmail.com";
    const rawPass = runtimeEnvPass || dbPass || envPass;
    const pass = rawPass ? normalizeSmtpPassword(rawPass, host) : "";
    const candidateFrom =
      (usingEnvCredentials && explicitEnvFrom) ||
      (usingEnvCredentials && explicitEnvUser ? `travelSguide <${user}>` : "") ||
      dbFrom ||
      explicitEnvFrom ||
      `travelSguide <${user}>`;
    const from = candidateFrom.includes("@") ? candidateFrom : `travelSguide <${user}>`;
    const is_enabled = row ? Boolean(Number(row.is_enabled)) : true;
    const password_source: "database" | "env" | "none" = runtimeEnvPass
      ? "env"
      : dbPass
        ? "database"
        : envPass
          ? "env"
          : "none";

    return {
      host,
      port,
      secure,
      user,
      pass,
      from,
      is_enabled,
      password_source,
      updated_at: row?.updated_at || null,
    };
  };

  const getEffectiveSmtpCandidates = async (): Promise<EffectiveSmtpConfig[]> => {
    let row: any = null;
    try {
      const res = await pool.query("SELECT * FROM smtp_settings WHERE id = 1");
      row = res.rows[0] || null;
    } catch {
      row = null;
    }

    const parseValidSmtpPort = (raw: unknown): number => {
      const n = Number(String(raw ?? "").trim());
      return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : 0;
    };
    const isPlaceholderValue = (val: string): boolean => {
      const lower = val.trim().toLowerCase();
      return !lower || lower.includes("seu-email@") || lower === "my_smtp_pass" || lower === "changeme";
    };

    const fileEnv = readEnvFallbackMap();
    const rawRtHost = (process.env.SMTP_HOST || "").trim();
    const rawRtPort = (process.env.SMTP_PORT || "").trim();
    const rtHost = isValidSmtpHost(rawRtHost) ? rawRtHost : isValidSmtpHost(rawRtPort) ? rawRtPort : "";
    const rtPort = parseValidSmtpPort(rawRtPort) || (!isValidSmtpHost(rawRtHost) ? parseValidSmtpPort(rawRtHost) : 0);
    const rawRtUser = (process.env.SMTP_USER || "").trim();
    const rtUser = !isPlaceholderValue(rawRtUser) && rawRtUser.includes("@") ? rawRtUser : "";
    const rawRtPass = (process.env.SMTP_PASS || "").trim();
    const rtPass = !isPlaceholderValue(rawRtPass) ? process.env.SMTP_PASS || "" : "";
    const rawRtFrom = (process.env.SMTP_FROM || "").trim();
    const rtFrom = !isPlaceholderValue(rawRtFrom) && rawRtFrom.includes("@") ? rawRtFrom : "";

    const rawFlHost = (fileEnv.SMTP_HOST || "").trim();
    const flHost = isValidSmtpHost(rawFlHost) ? rawFlHost : "";
    const flPort = parseValidSmtpPort(fileEnv.SMTP_PORT);
    const rawFlUser = (fileEnv.SMTP_USER || "").trim();
    const flUser = !isPlaceholderValue(rawFlUser) && rawFlUser.includes("@") ? rawFlUser : "";
    const rawFlPass = (fileEnv.SMTP_PASS || "").trim();
    const flPass = !isPlaceholderValue(rawFlPass) ? fileEnv.SMTP_PASS || "" : "";
    const rawFlFrom = (fileEnv.SMTP_FROM || "").trim();
    const flFrom = !isPlaceholderValue(rawFlFrom) && rawFlFrom.includes("@") ? rawFlFrom : "";

    const rawDbHost = (row?.smtp_host || "").trim();
    const dbHost = isValidSmtpHost(rawDbHost) ? rawDbHost : "";
    const dbPort = parseValidSmtpPort(row?.smtp_port);
    const rawDbUser = (row?.smtp_user || "").trim();
    const dbUser = !isPlaceholderValue(rawDbUser) && rawDbUser.includes("@") ? rawDbUser : "";
    const dbPass = row?.smtp_pass || "";
    const rawDbFrom = (row?.smtp_from || "").trim();
    const dbFrom = !isPlaceholderValue(rawDbFrom) && rawDbFrom.includes("@") ? rawDbFrom : "";
    const is_enabled = row ? Boolean(Number(row.is_enabled)) : true;

    const buildCandidate = (
      rawPassVal: string,
      candidateHost: string,
      candidatePort: number,
      candidateUser: string,
      candidateFrom: string,
      source: "database" | "env" | "none"
    ): EffectiveSmtpConfig | null => {
      const host = candidateHost || dbHost || flHost || "smtp.gmail.com";
      const pass = rawPassVal ? normalizeSmtpPassword(rawPassVal, host) : "";
      if (!pass) return null;
      const port = candidatePort || dbPort || flPort || 587;
      const user = candidateUser || dbUser || flUser || "lucasdias20032002@gmail.com";
      const fromRaw = candidateFrom || (candidateUser ? `travelSguide <${user}>` : "") || dbFrom || flFrom || `travelSguide <${user}>`;
      const from = fromRaw.includes("@") ? fromRaw : `travelSguide <${user}>`;
      const secure = port === 465 ? true : port === 587 ? false : Boolean(Number(row?.smtp_secure));
      return {
        host,
        port,
        secure,
        user,
        pass,
        from,
        is_enabled,
        password_source: source,
        updated_at: row?.updated_at || null,
      };
    };

    const rawCandidates = [
      buildCandidate(rtPass, rtHost, rtPort, rtUser, rtFrom, "env"),
      buildCandidate(dbPass, dbHost, dbPort, dbUser, dbFrom, "database"),
      buildCandidate(flPass, flHost, flPort, flUser, flFrom, "env"),
    ].filter((c): c is EffectiveSmtpConfig => c !== null);

    const seen = new Set<string>();
    const deduped: EffectiveSmtpConfig[] = [];
    for (const c of rawCandidates) {
      const key = `${c.host}|${c.port}|${c.user}|${c.pass}`;
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(c);
      }
    }

    if (deduped.length === 0) {
      deduped.push(await getEffectiveSmtpConfig());
    }
    return deduped;
  };

  const createEmailTransporter = (
    cfg: EffectiveSmtpConfig,
    override?: { port?: number; forceIpv4?: boolean }
  ) => {
    const targetPort = override?.port ?? cfg.port;
    const useDirectTls = targetPort === 465 ? true : targetPort === 587 ? false : cfg.secure;
    const transportOptions: Record<string, any> = {
      host: cfg.host,
      port: targetPort,
      secure: useDirectTls,
      requireTLS: !useDirectTls && targetPort === 587,
      auth: cfg.pass ? { user: cfg.user, pass: cfg.pass } : undefined,
      connectionTimeout: 12000,
      greetingTimeout: 12000,
      socketTimeout: 15000,
      tls: {
        minVersion: "TLSv1.2",
        servername: cfg.host,
      },
    };
    if (override?.forceIpv4) {
      transportOptions.family = 4;
    }
    return nodemailer.createTransport(transportOptions);
  };

  const isRetryableSmtpTransportError = (err: any): boolean => {
    const code = String(err?.code || "").toUpperCase();
    const msg = String(err?.message || "").toLowerCase();
    if (code === "EAUTH" || err?.responseCode === 535 || err?.responseCode === 534) {
      return false;
    }
    return (
      code === "ETIMEDOUT" ||
      code === "ECONNREFUSED" ||
      code === "ESOCKET" ||
      code === "ENETUNREACH" ||
      code === "EHOSTUNREACH" ||
      code === "ECONNRESET" ||
      msg.includes("greeting never received") ||
      msg.includes("connection timeout") ||
      msg.includes("timed out") ||
      msg.includes("starttls") ||
      msg.includes("wrong version number") ||
      msg.includes("tls")
    );
  };

  const getSmtpAttemptPlan = (cfg: EffectiveSmtpConfig): Array<{ port: number; forceIpv4: boolean }> => {
    const attempts: Array<{ port: number; forceIpv4: boolean }> = [{ port: cfg.port, forceIpv4: true }];
    if (cfg.port === 587) {
      attempts.push({ port: 465, forceIpv4: true });
    } else if (cfg.port === 465) {
      attempts.push({ port: 587, forceIpv4: true });
    }
    return attempts;
  };

  const dispatchTrackedEmail = async ({
    userId,
    recipientEmail,
    recipientName,
    emailType,
    subject,
    textBody,
    htmlBody,
  }: {
    userId: number | null;
    recipientEmail: string;
    recipientName: string;
    emailType: string;
    subject: string;
    textBody: string;
    htmlBody: string;
  }) => {
    const cleanEmail = sanitizeHeader(recipientEmail);
    const cleanName = sanitizeHeader(recipientName || cleanEmail.split("@")[0] || "Usuário");
    const cleanSubject = sanitizeHeader(subject);
    const candidates = await getEffectiveSmtpCandidates();
    const primaryCfg = candidates[0];

    let status = "pending_smtp";
    let messageId: string | null = null;
    let errorMsg: string | null = null;

    if (!primaryCfg.is_enabled) {
      status = "pending_smtp";
      errorMsg = "Disparo SMTP desativado nas configurações do administrador.";
    } else if (candidates.some((c) => Boolean(c.pass))) {
      outerLoop: for (const cfg of candidates) {
        if (!cfg.pass) continue;
        const attempts = getSmtpAttemptPlan(cfg);
        for (let idx = 0; idx < attempts.length; idx++) {
          const attempt = attempts[idx];
          const transporter = createEmailTransporter(cfg, attempt);
          try {
            const info = await transporter.sendMail({
              from: sanitizeHeader(cfg.from),
              to: cleanEmail,
              subject: cleanSubject,
              text: textBody,
              html: htmlBody,
            });
            status = "sent";
            messageId = info.messageId || null;
            errorMsg = null;
            console.log(
              `E-mail (${emailType}) enviado para ${cleanEmail} via ${cfg.host}:${attempt.port} (${cfg.password_source}, messageId=${messageId})`
            );
            break outerLoop;
          } catch (err: any) {
            status = "failed";
            errorMsg = err?.message || "Falha ao enviar e-mail via SMTP";
            console.error(
              `Erro ao enviar e-mail (${emailType}) para ${cleanEmail} via ${cfg.host}:${attempt.port} (${cfg.password_source}):`,
              err?.message || err
            );
            const hasNextAttempt = idx + 1 < attempts.length;
            if (!hasNextAttempt || !isRetryableSmtpTransportError(err)) {
              break;
            }
          } finally {
            try {
              transporter.close();
            } catch {
              // Ignore transporter close errors
            }
          }
        }
      }
    } else {
      errorMsg = "Senha SMTP não configurada no painel ou nas variáveis de ambiente.";
    }

    let logId: number | null = null;
    try {
      const logRes = await pool.query(
        `INSERT INTO email_logs (user_id, recipient_email, recipient_name, email_type, subject, status, provider_message_id, error_message, text_body, html_body)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [userId, cleanEmail, cleanName, emailType, cleanSubject, status, messageId, errorMsg, textBody, htmlBody]
      );
      logId = logRes.rows[0]?.id ?? null;
    } catch (logErr) {
      console.error("Erro ao gravar histórico de e-mail no Neon:", logErr);
    }

    return {
      sent: status === "sent",
      status,
      log_id: logId,
      recipient_email: cleanEmail,
      error_message: errorMsg,
      message:
        status === "sent"
          ? `E-mail enviado com sucesso para ${cleanEmail}.`
          : errorMsg || `E-mail registrado na fila para ${cleanEmail}.`,
    };
  };

  const sendWelcomeEmail = async ({
    userId,
    name,
    email,
    role,
    isVerified = false,
    appBaseUrl,
  }: {
    userId: number | null;
    name: string;
    email: string;
    role: string;
    isVerified?: boolean;
    appBaseUrl?: string;
  }) => {
    const cleanEmail = sanitizeHeader(email);
    const cleanName = sanitizeHeader(name || cleanEmail.split("@")[0] || "Viajante");
    const safeNameHtml = escapeHtml(cleanName);
    const safeEmailHtml = escapeHtml(cleanEmail);
    const isGuide = role === "guide";
    const roleLabel = isGuide ? "Guia Parceiro" : role === "admin" ? "Administrador" : "Viajante";
    const appUrl = (appBaseUrl || getConfiguredPublicAppUrl() || "https://travelsguide.com.br").replace(/\/+$/, "");
    const safeAppUrl = escapeHtml(appUrl);
    const targetPath = isGuide ? "/my-tours" : "/tours";
    const ctaText = isGuide
      ? (isVerified ? "Acessar Painel do Guia" : "Acompanhar Aprovação no Painel")
      : "Explorar Passeios";
    const subject = `Bem-vindo(a) à travelSguide, ${cleanName}!`;

    const textBody = [
      `Olá, ${cleanName}!`,
      "",
      `Sua conta (${roleLabel}) foi criada com sucesso na plataforma travelSguide.`,
      isGuide
        ? (isVerified
            ? "Seu perfil de Guia já está aprovado! Acesse o Painel do Guia para configurar sua chave Pix e cadastrar seus passeios."
            : "Seu cadastro de Guia foi enviado para aprovação do administrador. Assim que for aprovado, a criação de novos passeios será liberada no seu Painel do Guia.")
        : "Agora você pode explorar passeios locais, verificar itinerários completos, conversar diretamente com os guias pelo chat e fazer reservas com pagamento Pix.",
      "",
      `Acesse: ${appUrl}${targetPath}`,
      "",
      "Equipe travelSguide",
    ].join("\n");

    const htmlBody = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden;">
        <div style="background: #2563eb; padding: 28px 32px; color: #ffffff;">
          <p style="margin: 0 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.85;">travelSguide</p>
          <h1 style="margin: 0; font-size: 22px; font-weight: 700;">Bem-vindo(a), ${safeNameHtml}!</h1>
        </div>
        <div style="padding: 28px 32px; color: #18181b; line-height: 1.6; font-size: 15px;">
          <p style="margin-top: 0;">Seu cadastro na plataforma <strong>travelSguide</strong> foi confirmado com sucesso.</p>
          <div style="background: #f4f4f5; border-radius: 12px; padding: 16px 20px; margin: 20px 0; font-size: 14px;">
            <p style="margin: 0 0 6px;"><strong>Nome:</strong> ${safeNameHtml}</p>
            <p style="margin: 0 0 6px;"><strong>E-mail:</strong> ${safeEmailHtml}</p>
            <p style="margin: 0 0 6px;"><strong>Perfil:</strong> ${roleLabel}</p>
            ${isGuide ? `<p style="margin: 0;"><strong>Status do Guia:</strong> ${isVerified ? "Aprovado para criar passeios" : "Aguardando aprovação do administrador"}</p>` : ""}
          </div>
          ${
            isGuide
              ? (isVerified
                  ? `<p>Como <strong>Guia Parceiro</strong> aprovado, você já pode acessar o Painel do Guia para configurar sua chave Pix, biografia e cadastrar passeios com fotos, etapas do roteiro e rotas no mapa.</p>`
                  : `<p>Seu cadastro como <strong>Guia Parceiro</strong> foi encaminhado para aprovação do administrador. O botão de liberação já foi enviado para análise e, assim que aprovado, você poderá cadastrar novos passeios no seu Painel do Guia.</p>`)
              : `<p>Como <strong>Viajante</strong>, você já pode explorar destinos brasileiros, tirar dúvidas em tempo real com os guias pelo chat e reservar suas experiências com segurança via Pix.</p>`
          }
          <div style="margin: 28px 0 12px;">
            <a href="${safeAppUrl}${targetPath}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 24px; border-radius: 10px; font-size: 14px;">
              ${ctaText}
            </a>
          </div>
          <hr style="border: 0; border-top: 1px solid #e4e4e7; margin: 24px 0;">
          <p style="margin: 0; font-size: 12px; color: #71717a;">
            Precisa de ajuda? Fale conosco em contato.softdesk@gmail.com.
          </p>
        </div>
      </div>
    `;

    const result = await dispatchTrackedEmail({
      userId,
      recipientEmail: cleanEmail,
      recipientName: cleanName,
      emailType: "welcome",
      subject,
      textBody,
      htmlBody,
    });

    return {
      sent: result.sent,
      status: result.status,
      log_id: result.log_id,
      recipient_email: result.recipient_email,
      error_message: result.error_message,
      message: result.sent
        ? `E-mail de boas-vindas enviado para ${cleanEmail}.`
        : result.status === "failed"
          ? `Cadastro confirmado, mas o envio do e-mail falhou: ${result.error_message || "verifique usuário e Senha de App SMTP."}`
          : `Cadastro confirmado! E-mail de boas-vindas registrado para ${cleanEmail}.`,
    };
  };

  const fetchJoinedBookingById = async (bookingId: number) => {
    const res = await pool.query(
      `SELECT 
        bookings.*, 
        tours.title as tour_title, 
        tours.location as tour_location,
        tours.image_url as tour_image_url,
        tours.price as tour_unit_price,
        traveler.name as traveler_name, 
        traveler.email as traveler_email,
        guide.name as guide_name,
        guide.email as guide_email,
        guide.id as guide_id,
        guide.pix_key as guide_pix_key,
        guide.avatar as guide_avatar
      FROM bookings
      JOIN tours ON bookings.tour_id = tours.id
      JOIN users as traveler ON bookings.traveler_id = traveler.id
      JOIN users as guide ON tours.guide_id = guide.id
      WHERE bookings.id = $1`,
      [bookingId]
    );
    if (res.rows.length === 0) return null;
    const b = res.rows[0];
    return {
      ...b,
      amount: parseFloat(b.amount),
      fee_amount: parseFloat(b.fee_amount),
    };
  };

  const getPurchaseNotificationTargets = async (): Promise<Array<{ name: string; email: string; recipientId?: number }>> => {
    const targets = new Map<string, { name: string; email: string; recipientId?: number }>();
    const envRaw = (process.env.PURCHASE_NOTIFICATION_EMAIL || "").trim();
    if (envRaw) {
      for (const candidate of envRaw.split(",")) {
        const clean = sanitizeHeader(candidate).toLowerCase();
        if (isValidEmail(clean) && !targets.has(clean)) {
          targets.set(clean, { name: "Administrador travelSguide", email: clean });
        }
      }
    }

    try {
      const recRes = await pool.query(
        `SELECT id, name, email FROM email_recipients WHERE is_active = 1 AND recipient_type = 'admin' ORDER BY id ASC`
      );
      for (const row of recRes.rows) {
        const clean = sanitizeHeader(String(row.email || "")).toLowerCase();
        if (isValidEmail(clean) && !targets.has(clean)) {
          targets.set(clean, {
            name: sanitizeHeader(String(row.name || "Administrador")),
            email: clean,
            recipientId: Number(row.id),
          });
        }
      }
    } catch {
      // Ignore if optional recipients lookup fails
    }

    if (targets.size === 0) {
      const cfg = await getEffectiveSmtpConfig();
      const smtpOwner = sanitizeHeader(cfg.user || "").toLowerCase();
      if (isValidEmail(smtpOwner)) {
        targets.set(smtpOwner, { name: "Lucas Dias", email: smtpOwner });
      } else {
        targets.set("lucasdias20032002@gmail.com", {
          name: "Lucas Dias",
          email: "lucasdias20032002@gmail.com",
        });
      }
    }

    return Array.from(targets.values());
  };

  const formatBrlCurrency = (val: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number.isFinite(val) ? val : 0);

  const formatTourDatePtBr = (rawDate: string | null | undefined) => {
    const clean = String(rawDate || "").trim();
    if (!clean) return "A combinar";
    const parsed = new Date(`${clean}T00:00:00`);
    return isNaN(parsed.getTime()) ? clean : parsed.toLocaleDateString("pt-BR");
  };

  const sendPurchaseConfirmationEmails = async (
    bookingId: number,
    stage: "received" | "confirmed"
  ) => {
    const booking = await fetchJoinedBookingById(bookingId);
    if (!booking) {
      return {
        sent: false,
        status: "failed",
        log_id: null,
        recipient_email: "",
        error_message: "Reserva não encontrada para envio de e-mail.",
        message: "Reserva não encontrada para envio de e-mail.",
      };
    }

    const appUrl = (getConfiguredPublicAppUrl() || "https://travelsguide.com.br").replace(/\/+$/, "");
    const safeAppUrl = escapeHtml(appUrl);
    const tourTitle = sanitizeHeader(String(booking.tour_title || "Passeio Turístico"));
    const tourLocation = sanitizeHeader(String(booking.tour_location || "Santa Catarina"));
    const travelerName = sanitizeHeader(String(booking.traveler_name || "Viajante"));
    const travelerEmail = sanitizeHeader(String(booking.traveler_email || "")).toLowerCase();
    const guideName = sanitizeHeader(String(booking.guide_name || "Guia Parceiro"));
    const guidePix = sanitizeHeader(String(booking.guide_pix_key || "Não informada"));
    const receiptInfo = sanitizeHeader(String(booking.receipt_info || "Pix informado"));
    const formattedDate = formatTourDatePtBr(booking.tour_date);
    const tourTime = sanitizeHeader(String(booking.tour_time || "A combinar"));
    const dependentsCount = Math.max(0, Number(booking.dependents || 0));
    const totalParticipants = 1 + dependentsCount;
    const totalFormatted = formatBrlCurrency(Number(booking.amount || 0));
    const feeFormatted = formatBrlCurrency(Number(booking.fee_amount || 0));
    const isConfirmedStage = stage === "confirmed";
    const statusLabel = isConfirmedStage ? "Compra Confirmada / Pagamento Aprovado" : "Compra Recebida / Pagamento Pix Informado";
    const emailType = isConfirmedStage ? "purchase_confirmed" : "purchase_received";

    const safeTourTitle = escapeHtml(tourTitle);
    const safeTourLocation = escapeHtml(tourLocation);
    const safeTravelerName = escapeHtml(travelerName);
    const safeTravelerEmail = escapeHtml(travelerEmail || "-");
    const safeGuideName = escapeHtml(guideName);
    const safeGuidePix = escapeHtml(guidePix);
    const safeReceipt = escapeHtml(receiptInfo);
    const safeDate = escapeHtml(formattedDate);
    const safeTime = escapeHtml(tourTime);
    const safeTotal = escapeHtml(totalFormatted);
    const safeFee = escapeHtml(feeFormatted);
    const safeStatusLabel = escapeHtml(statusLabel);

    const ownerSubject = isConfirmedStage
      ? `Compra Confirmada #${booking.id} · ${tourTitle} (${totalFormatted})`
      : `Nova Compra Recebida (Pix) #${booking.id} · ${tourTitle} (${totalFormatted})`;

    const ownerTargets = await getPurchaseNotificationTargets();
    const ownerResults: Array<Awaited<ReturnType<typeof dispatchTrackedEmail>>> = [];

    for (const target of ownerTargets) {
      const safeRecipientName = escapeHtml(target.name);
      const ownerText = [
        `Olá, ${target.name}!`,
        "",
        isConfirmedStage
          ? `Uma compra foi confirmada na plataforma travelSguide (Reserva #${booking.id}).`
          : `Um viajante registrou o pagamento Pix de uma compra na plataforma travelSguide (Reserva #${booking.id}).`,
        "",
        `Status: ${statusLabel}`,
        `Passeio: ${tourTitle} (${tourLocation})`,
        `Data e Horário: ${formattedDate} às ${tourTime}`,
        `Participantes: ${totalParticipants} pessoa(s) (${dependentsCount} acompanhante(s))`,
        `Valor Total: ${totalFormatted}`,
        `Taxa da Plataforma: ${feeFormatted}`,
        `Comprovante / Pix informado: ${receiptInfo}`,
        `Viajante: ${travelerName} (${travelerEmail || "sem e-mail"})`,
        `Guia: ${guideName} (Pix: ${guidePix})`,
        "",
        `Gerenciar no Painel Admin: ${appUrl}/admin`,
      ].join("\n");

      const ownerHtml = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden;">
          <div style="background: ${isConfirmedStage ? "#059669" : "#2563eb"}; padding: 26px 30px; color: #ffffff;">
            <p style="margin: 0 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.9;">travelSguide · Notificação de Compra</p>
            <h1 style="margin: 0; font-size: 21px; font-weight: 700;">${isConfirmedStage ? "Compra Confirmada" : "Nova Compra Recebida (Pix)"} · #${booking.id}</h1>
          </div>
          <div style="padding: 26px 30px; color: #18181b; line-height: 1.6; font-size: 14px;">
            <p style="margin-top: 0;">Olá, <strong>${safeRecipientName}</strong>!</p>
            <p>${isConfirmedStage ? "O pagamento da reserva abaixo foi aprovado e a compra está confirmada na plataforma." : "Uma nova compra com confirmação de Pix foi registrada na plataforma e está disponível para validação no painel."}</p>
            <div style="background: #f4f4f5; border-radius: 12px; padding: 16px 20px; margin: 18px 0;">
              <p style="margin: 0 0 6px;"><strong>Status:</strong> ${safeStatusLabel}</p>
              <p style="margin: 0 0 6px;"><strong>Passeio:</strong> ${safeTourTitle} (${safeTourLocation})</p>
              <p style="margin: 0 0 6px;"><strong>Data e Horário:</strong> ${safeDate} às ${safeTime}</p>
              <p style="margin: 0 0 6px;"><strong>Participantes:</strong> ${totalParticipants} pessoa(s) (${dependentsCount} acompanhante(s))</p>
              <p style="margin: 0 0 6px;"><strong>Valor Total:</strong> ${safeTotal} <span style="color: #52525b;">(Taxa plataforma: ${safeFee})</span></p>
              <p style="margin: 0 0 6px;"><strong>Comprovante / Referência Pix:</strong> ${safeReceipt}</p>
              <p style="margin: 0 0 6px;"><strong>Viajante:</strong> ${safeTravelerName} (${safeTravelerEmail})</p>
              <p style="margin: 0;"><strong>Guia Responsável:</strong> ${safeGuideName} · Pix: ${safeGuidePix}</p>
            </div>
            <div style="margin: 24px 0 8px;">
              <a href="${safeAppUrl}/admin" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 22px; border-radius: 10px; font-size: 14px;">
                Acessar Painel Administrativo
              </a>
            </div>
            <hr style="border: 0; border-top: 1px solid #e4e4e7; margin: 22px 0;">
            <p style="margin: 0; font-size: 12px; color: #71717a;">
              Aviso automático enviado pela travelSguide mediante confirmação da compra.
            </p>
          </div>
        </div>
      `;

      const dispatched = await dispatchTrackedEmail({
        userId: Number(booking.traveler_id) || null,
        recipientEmail: target.email,
        recipientName: target.name,
        emailType,
        subject: ownerSubject,
        textBody: ownerText,
        htmlBody: ownerHtml,
      });
      ownerResults.push(dispatched);

      if (dispatched.sent && target.recipientId) {
        await pool
          .query("UPDATE email_recipients SET last_sent_at = CURRENT_TIMESTAMP WHERE id = $1", [target.recipientId])
          .catch(() => undefined);
      }
    }

    const ownerEmailSet = new Set(ownerTargets.map((t) => t.email));
    let travelerResult: Awaited<ReturnType<typeof dispatchTrackedEmail>> | null = null;
    if (isValidEmail(travelerEmail) && !ownerEmailSet.has(travelerEmail)) {
      const travelerSubject = isConfirmedStage
        ? `Reserva Confirmada #${booking.id} · ${tourTitle}`
        : `Pedido Recebido #${booking.id} · ${tourTitle}`;
      const travelerText = [
        `Olá, ${travelerName}!`,
        "",
        isConfirmedStage
          ? `Sua compra para o passeio "${tourTitle}" foi confirmada com sucesso!`
          : `Recebemos o registro da sua compra e pagamento Pix para o passeio "${tourTitle}".`,
        "",
        `Código da Reserva: #${booking.id}`,
        `Data e Horário: ${formattedDate} às ${tourTime}`,
        `Local: ${tourLocation}`,
        `Guia: ${guideName}`,
        `Valor: ${totalFormatted}`,
        "",
        `Acompanhe sua reserva e voucher em: ${appUrl}/my-bookings`,
      ].join("\n");
      const travelerHtml = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden;">
          <div style="background: ${isConfirmedStage ? "#059669" : "#2563eb"}; padding: 26px 30px; color: #ffffff;">
            <p style="margin: 0 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.9;">travelSguide</p>
            <h1 style="margin: 0; font-size: 21px; font-weight: 700;">${isConfirmedStage ? "Sua compra foi confirmada!" : "Recebemos sua solicitação de reserva"}</h1>
          </div>
          <div style="padding: 26px 30px; color: #18181b; line-height: 1.6; font-size: 14px;">
            <p style="margin-top: 0;">Olá, <strong>${safeTravelerName}</strong>!</p>
            <p>${isConfirmedStage ? "Seu pagamento foi confirmado e o voucher do seu passeio já está disponível na plataforma." : "Registramos o pagamento Pix informado e nossa equipe está validando sua reserva."}</p>
            <div style="background: #f4f4f5; border-radius: 12px; padding: 16px 20px; margin: 18px 0;">
              <p style="margin: 0 0 6px;"><strong>Reserva:</strong> #${booking.id}</p>
              <p style="margin: 0 0 6px;"><strong>Passeio:</strong> ${safeTourTitle} (${safeTourLocation})</p>
              <p style="margin: 0 0 6px;"><strong>Data e Horário:</strong> ${safeDate} às ${safeTime}</p>
              <p style="margin: 0 0 6px;"><strong>Guia:</strong> ${safeGuideName}</p>
              <p style="margin: 0;"><strong>Valor Total:</strong> ${safeTotal}</p>
            </div>
            <div style="margin: 24px 0 8px;">
              <a href="${safeAppUrl}/my-bookings" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 22px; border-radius: 10px; font-size: 14px;">
                Ver Minhas Reservas
              </a>
            </div>
          </div>
        </div>
      `;

      travelerResult = await dispatchTrackedEmail({
        userId: Number(booking.traveler_id) || null,
        recipientEmail: travelerEmail,
        recipientName: travelerName,
        emailType,
        subject: travelerSubject,
        textBody: travelerText,
        htmlBody: travelerHtml,
      });
    }

    const primaryOwner = ownerResults[0] || travelerResult;
    const anySent = ownerResults.some((r) => r.sent) || Boolean(travelerResult?.sent);
    return {
      sent: anySent,
      status: anySent ? "sent" : primaryOwner?.status || "pending_smtp",
      log_id: primaryOwner?.log_id ?? null,
      recipient_email: ownerTargets.map((t) => t.email).join(", "),
      error_message: primaryOwner?.error_message ?? null,
      message: anySent
        ? `E-mail de confirmação enviado para ${ownerTargets.map((t) => t.email).join(", ")}.`
        : primaryOwner?.error_message || `Notificação registrada para ${ownerTargets.map((t) => t.email).join(", ")}.`,
    };
  };

  const sendGuideApplicationEmail = async (
    application: Record<string, any>,
    stage: "submitted" | "confirmed" | "approved" | "rejected",
    options?: {
      userId?: number | null;
      appBaseUrl?: string;
      skipApplicantEmail?: boolean;
      skipOwnerEmail?: boolean;
    }
  ) => {
    const appUrl = (options?.appBaseUrl || getConfiguredPublicAppUrl() || "https://travelsguide.com.br").replace(/\/+$/, "");
    const safeAppUrl = escapeHtml(appUrl);
    const appId = Number(application.id) || 0;
    const appName = sanitizeHeader(String(application.name || "Guia Candidato"));
    const appEmail = sanitizeHeader(String(application.email || "")).toLowerCase();
    const appPhone = sanitizeHeader(String(application.phone || "Não informado"));
    const appCity = sanitizeHeader(String(application.city || "Não informada"));
    const appPixKey = sanitizeHeader(String(application.pix_key || "Não informada"));
    const appLanguages = sanitizeHeader(String(application.languages || "Não informado"));
    const appSpecialties = sanitizeHeader(String(application.specialties || "Não informado"));
    const appExperience = String(application.experience || "Não informada").trim();
    const nowFormatted = new Date().toLocaleString("pt-BR");

    let resolvedUserId = options?.userId ?? null;
    if (!resolvedUserId && isValidEmail(appEmail)) {
      const matchedUser = await pool
        .query("SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1", [appEmail])
        .catch(() => ({ rows: [] as any[] }));
      if (matchedUser.rows.length > 0) {
        resolvedUserId = Number(matchedUser.rows[0].id);
      }
    }

    const approvalToken = signGuideApprovalToken({
      applicationId: appId || null,
      userId: resolvedUserId,
      email: appEmail || "guia@travelsguide.com.br",
    });
    const approvalUrl = `${appUrl}/aprovar-guia?token=${encodeURIComponent(approvalToken)}`;
    const safeApprovalUrl = escapeHtml(approvalUrl);

    const stageMeta =
      stage === "confirmed"
        ? {
            emailType: "guide_application_confirmed",
            color: "#059669",
            badgeText: "Dados Confirmados pelo Guia · Aguardando Aprovação",
            headline: "Confirmação de Dados — Guia Parceiro",
            subject: `Aprovar Guia Parceiro #${appId} · ${appName} (${appCity})`,
            intro: "O candidato revisou e confirmou os dados enviados. Clique no botão abaixo para aprovar o cadastro como guia e liberar a criação de passeios.",
          }
        : stage === "approved"
          ? {
              emailType: "guide_application_approved",
              color: "#047857",
              badgeText: "Cadastro Aprovado · Criação de Passeios Liberada",
              headline: "Cadastro de Guia Parceiro Aprovado",
              subject: `Guia Parceiro Aprovado #${appId} · ${appName} (${appCity})`,
              intro: "Este cadastro de guia parceiro foi aprovado e a criação de novos passeios já está liberada.",
            }
          : stage === "rejected"
            ? {
                emailType: "guide_application_rejected",
                color: "#dc2626",
                badgeText: "Cadastro Recusado",
                headline: "Cadastro de Guia Não Aprovado",
                subject: `Cadastro de Guia Recusado #${appId} · ${appName}`,
                intro: "Este cadastro de guia parceiro foi marcado como não aprovado.",
              }
            : {
                emailType: "guide_application_submitted",
                color: "#2563eb",
                badgeText: "Novo Cadastro · Aguardando Aprovação",
                headline: "Novo Cadastro de Guia — Aprovação Necessária",
                subject: `Aprovar Cadastro de Guia #${appId} · ${appName} (${appCity})`,
                intro: "Um profissional enviou os dados para atuar como guia na travelSguide. Clique no botão abaixo para aprovar o cadastro e liberar a criação de passeios.",
              };

    const safeName = escapeHtml(appName);
    const safeEmail = escapeHtml(appEmail || "-");
    const safePhone = escapeHtml(appPhone);
    const safeCity = escapeHtml(appCity);
    const safePixKey = escapeHtml(appPixKey);
    const safeLanguages = escapeHtml(appLanguages);
    const safeSpecialties = escapeHtml(appSpecialties);
    const safeExperience = escapeHtml(appExperience).replace(/\r?\n/g, "<br>");
    const safeNow = escapeHtml(nowFormatted);

    const needsApprovalButton = stage === "submitted" || stage === "confirmed";

    const ownerText = [
      `travelSguide — ${stageMeta.headline}`,
      "",
      stageMeta.intro,
      "",
      `Código do Cadastro: #${appId}`,
      `Etapa: ${stageMeta.badgeText}`,
      `Nome Completo: ${appName}`,
      `E-mail Profissional: ${appEmail}`,
      `Telefone / WhatsApp: ${appPhone}`,
      `Cidade de Atuação: ${appCity}`,
      `Chave Pix: ${appPixKey}`,
      `Idiomas: ${appLanguages}`,
      `Especialidades: ${appSpecialties}`,
      "",
      "Experiência / Apresentação:",
      appExperience,
      "",
      `Registrado em: ${nowFormatted}`,
      needsApprovalButton
        ? `APROVAR CADASTRO DE GUIA E LIBERAR PASSEIOS: ${approvalUrl}`
        : `Acessar plataforma: ${appUrl}`,
    ].join("\n");

    const ownerActionHtml = needsApprovalButton
      ? `
          <div style="margin: 24px 0 8px; padding: 18px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 14px; text-align: center;">
            <p style="margin: 0 0 12px; font-size: 13px; color: #065f46; font-weight: 600;">
              A criação de passeios permanecerá bloqueada até você aprovar este guia:
            </p>
            <a href="${safeApprovalUrl}" style="display: inline-block; background: #059669; color: #ffffff; text-decoration: none; font-weight: 700; padding: 14px 26px; border-radius: 12px; font-size: 15px;">
              Aprovar Cadastro de Guia e Liberar Passeios
            </a>
          </div>
        `
      : `
          <div style="margin: 24px 0 8px;">
            <a href="${safeAppUrl}" style="display: inline-block; background: ${stageMeta.color}; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 22px; border-radius: 10px; font-size: 14px;">
              Abrir travelSguide
            </a>
          </div>
        `;

    const ownerHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden;">
        <div style="background: ${stageMeta.color}; padding: 26px 30px; color: #ffffff;">
          <p style="margin: 0 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.9;">travelSguide · Guia Parceiro</p>
          <h1 style="margin: 0; font-size: 21px; font-weight: 700;">${escapeHtml(stageMeta.headline)}</h1>
        </div>
        <div style="padding: 26px 30px; color: #18181b; line-height: 1.6; font-size: 14px;">
          <p style="margin-top: 0;">${escapeHtml(stageMeta.intro)}</p>
          <table style="width: 100%; border-collapse: collapse; margin: 18px 0; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e4e4e7;">
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7; color: #52525b;">Cadastro</td><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7; font-weight: 700;">#${appId} (${escapeHtml(stageMeta.badgeText)})</td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7; color: #52525b;">Nome Completo</td><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7; font-weight: 600;">${safeName}</td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7; color: #52525b;">E-mail Profissional</td><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7;">${safeEmail}</td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7; color: #52525b;">Telefone / WhatsApp</td><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7;">${safePhone}</td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7; color: #52525b;">Cidade de Atuação</td><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7; font-weight: 600;">${safeCity}</td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7; color: #52525b;">Chave Pix</td><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7; font-family: monospace;">${safePixKey}</td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7; color: #52525b;">Idiomas</td><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7;">${safeLanguages}</td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7; color: #52525b;">Especialidades</td><td style="padding: 10px 14px; border-bottom: 1px solid #e4e4e7;">${safeSpecialties}</td></tr>
            <tr><td style="padding: 10px 14px; color: #52525b;">Data</td><td style="padding: 10px 14px;">${safeNow}</td></tr>
          </table>
          <div style="background: #f4f4f5; border-left: 4px solid ${stageMeta.color}; border-radius: 8px; padding: 14px 16px; margin: 16px 0;">
            <p style="margin: 0 0 6px; font-weight: 700; color: #18181b;">Experiência / Apresentação:</p>
            <p style="margin: 0; color: #3f3f46;">${safeExperience}</p>
          </div>
          ${ownerActionHtml}
        </div>
      </div>
    `;

    const ownerTargets = await getPurchaseNotificationTargets();
    const ownerResults: Array<Awaited<ReturnType<typeof dispatchTrackedEmail>>> = [];

    if (!options?.skipOwnerEmail) {
      for (const target of ownerTargets) {
        const dispatched = await dispatchTrackedEmail({
          userId: null,
          recipientEmail: target.email,
          recipientName: target.name,
          emailType: stageMeta.emailType,
          subject: stageMeta.subject,
          textBody: ownerText,
          htmlBody: ownerHtml,
        });
        ownerResults.push(dispatched);
        if (dispatched.sent && target.recipientId) {
          await pool
            .query("UPDATE email_recipients SET last_sent_at = CURRENT_TIMESTAMP WHERE id = $1", [target.recipientId])
            .catch(() => undefined);
        }
      }
    }

    const ownerEmailSet = new Set(ownerTargets.map((t) => t.email));
    let applicantResult: Awaited<ReturnType<typeof dispatchTrackedEmail>> | null = null;
    if (!options?.skipApplicantEmail && isValidEmail(appEmail) && !ownerEmailSet.has(appEmail)) {
      const applicantSubject =
        stage === "confirmed"
          ? `Confirmação recebida #${appId} · Seja um Guia Parceiro travelSguide`
          : stage === "approved"
            ? `Parabéns! Seu cadastro de Guia #${appId} foi aprovado`
            : stage === "rejected"
              ? `Atualização sobre seu cadastro de Guia #${appId}`
              : `Recebemos seu cadastro #${appId} · Guia Parceiro travelSguide`;
      const applicantTargetUrl = stage === "approved" ? `${appUrl}/cadastrar-passeio` : `${appUrl}/my-tours`;
      const safeApplicantTargetUrl = escapeHtml(applicantTargetUrl);
      const applicantCta = stage === "approved" ? "Cadastrar Meu Primeiro Passeio" : "Acessar Área do Guia";
      const applicantIntro =
        stage === "confirmed"
          ? "Confirmamos o recebimento dos seus dados como Guia Parceiro. Seu cadastro está em análise e a criação de passeios será liberada assim que for aprovado pelo administrador."
          : stage === "approved"
            ? "Seu cadastro como Guia Parceiro na travelSguide foi aprovado! A criação de novos passeios já está liberada para sua conta."
            : stage === "rejected"
              ? "No momento seu cadastro de Guia Parceiro não foi aprovado. Caso queira atualizar suas informações, entre em contato conosco."
              : "Recebemos os dados do seu cadastro de Guia Parceiro! A criação de novos passeios será liberada assim que o administrador aprovar seu cadastro.";

      const applicantText = [
        `Olá, ${appName}!`,
        "",
        applicantIntro,
        "",
        `Código: #${appId}`,
        `Nome: ${appName}`,
        `Telefone / WhatsApp: ${appPhone}`,
        `Cidade: ${appCity}`,
        `Chave Pix: ${appPixKey}`,
        `Idiomas: ${appLanguages}`,
        `Especialidades: ${appSpecialties}`,
        `Experiência: ${appExperience}`,
        "",
        `Acesse a plataforma: ${applicantTargetUrl}`,
      ].join("\n");
      const applicantHtml = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden;">
          <div style="background: ${stageMeta.color}; padding: 24px 28px; color: #ffffff;">
            <p style="margin: 0 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.9;">travelSguide</p>
            <h1 style="margin: 0; font-size: 20px; font-weight: 700;">${escapeHtml(applicantSubject)}</h1>
          </div>
          <div style="padding: 24px 28px; color: #18181b; line-height: 1.6; font-size: 14px;">
            <p style="margin-top: 0;">Olá, <strong>${safeName}</strong>!</p>
            <p>${escapeHtml(applicantIntro)}</p>
            <div style="background: #f4f4f5; border-radius: 12px; padding: 16px 20px; margin: 16px 0;">
              <p style="margin: 0 0 6px;"><strong>Código:</strong> #${appId}</p>
              <p style="margin: 0 0 6px;"><strong>Cidade:</strong> ${safeCity}</p>
              <p style="margin: 0 0 6px;"><strong>Telefone / WhatsApp:</strong> ${safePhone}</p>
              <p style="margin: 0 0 6px;"><strong>Chave Pix:</strong> ${safePixKey}</p>
              <p style="margin: 0 0 6px;"><strong>Idiomas:</strong> ${safeLanguages}</p>
              <p style="margin: 0 0 6px;"><strong>Especialidades:</strong> ${safeSpecialties}</p>
              <p style="margin: 0;"><strong>Experiência:</strong> ${safeExperience}</p>
            </div>
            <div style="margin: 20px 0 6px;">
              <a href="${safeApplicantTargetUrl}" style="display: inline-block; background: ${stageMeta.color}; color: #ffffff; text-decoration: none; font-weight: 600; padding: 11px 20px; border-radius: 10px; font-size: 14px;">
                ${applicantCta}
              </a>
            </div>
          </div>
        </div>
      `;
      applicantResult = await dispatchTrackedEmail({
        userId: resolvedUserId,
        recipientEmail: appEmail,
        recipientName: appName,
        emailType: stageMeta.emailType,
        subject: applicantSubject,
        textBody: applicantText,
        htmlBody: applicantHtml,
      });
    }

    const primaryOwner = ownerResults[0] || applicantResult;
    const anySent = ownerResults.some((r) => r.sent) || Boolean(applicantResult?.sent);
    return {
      sent: anySent,
      status: anySent ? "sent" : primaryOwner?.status || "pending_smtp",
      log_id: primaryOwner?.log_id ?? null,
      recipient_email: ownerTargets.map((t) => t.email).join(", "),
      error_message: primaryOwner?.error_message ?? null,
      message: anySent
        ? `E-mail com os dados e botão de aprovação enviado para ${ownerTargets.map((t) => t.email).join(", ")}.`
        : primaryOwner?.error_message || `Notificação registrada para ${ownerTargets.map((t) => t.email).join(", ")}.`,
    };
  };

  const createPendingGuideApplicationAndNotify = async ({
    user,
    req,
    skipApplicantEmail = true,
    experienceNote = "Cadastro realizado na plataforma como Guia Parceiro. Aguardando aprovação para criação de passeios.",
  }: {
    user: Record<string, any>;
    req?: express.Request;
    skipApplicantEmail?: boolean;
    experienceNote?: string;
  }) => {
    const cleanEmail = String(user.email || "").trim().toLowerCase();
    const cleanName = String(user.name || "Guia Candidato").trim();
    const existingPending = await pool.query(
      `SELECT * FROM guide_applications WHERE LOWER(email) = $1 AND status IN ('pending', 'confirmed') ORDER BY id DESC LIMIT 1`,
      [cleanEmail]
    );
    let application = existingPending.rows[0] || null;
    if (!application) {
      const insertedApp = await pool.query(
        `INSERT INTO guide_applications (name, email, phone, city, pix_key, languages, specialties, experience, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending')
         RETURNING *`,
        [
          cleanName,
          cleanEmail,
          String(user.phone || ""),
          String(user.city || "A informar"),
          String(user.pix_key || ""),
          String(user.languages || "Português"),
          String(user.specialties || ""),
          String(user.bio || "").trim() || experienceNote,
        ]
      );
      application = insertedApp.rows[0];
    }
    const emailResult = await sendGuideApplicationEmail(application, "submitted", {
      userId: Number(user.id) || null,
      appBaseUrl: resolveEmailBaseUrl(req),
      skipApplicantEmail,
    });
    return { application, emailResult };
  };

  app.get("/api/auth/me", async (req, res) => {
    try {
      const verified = getAuthenticatedUserFromReq(req);
      if (!verified) {
        return res.status(401).json({ error: "Sessão não autenticada." });
      }
      const result = await pool.query(
        `SELECT ${SAFE_USER_RETURNING} FROM users WHERE id = $1 LIMIT 1`,
        [Number(verified.id)]
      );
      if (result.rows.length === 0) {
        clearSessionCookie(req, res);
        return res.status(401).json({ error: "Usuário não encontrado." });
      }
      const user = result.rows[0];
      const auth_token = signAuthToken(user as { id: number; email: string; role: string });
      res.json({ user, auth_token });
    } catch (error) {
      console.error("Erro ao validar sessão atual:", error);
      res.status(500).json({ error: "Erro ao verificar sessão" });
    }
  });

  app.post("/api/logout", (req, res) => {
    clearSessionCookie(req, res);
    res.json({ success: true });
  });

  app.post("/api/auth/become-guide", requireAuth, async (req, res) => {
    try {
      const authUser = (req as any).authUser as { id: number; email: string; role: string };
      const existingRes = await pool.query(
        `SELECT ${SAFE_USER_RETURNING} FROM users WHERE id = $1 LIMIT 1`,
        [Number(authUser.id)]
      );
      if (existingRes.rows.length === 0) {
        return res.status(404).json({ error: "Conta não encontrada." });
      }
      const current = existingRes.rows[0];
      if (current.role === "admin") {
        return res.status(403).json({ error: "Contas administrativas não podem ser convertidas aqui." });
      }

      const { city, phone, pix_key, languages, specialties, bio } = req.body || {};
      const updatedRes = await pool.query(
        `UPDATE users
         SET role = 'guide',
             is_verified = CASE WHEN is_verified = 1 OR verification_status = 'verified' THEN 1 ELSE 0 END,
             verification_status = CASE WHEN is_verified = 1 OR verification_status = 'verified' THEN 'verified' ELSE 'pending' END,
             city = COALESCE(NULLIF($1, ''), city),
             phone = COALESCE(NULLIF($2, ''), phone),
             pix_key = COALESCE(NULLIF($3, ''), pix_key),
             languages = COALESCE(NULLIF($4, ''), languages, 'Português'),
             specialties = COALESCE(NULLIF($5, ''), specialties),
             bio = COALESCE(NULLIF($6, ''), bio)
         WHERE id = $7
         RETURNING ${SAFE_USER_RETURNING}`,
        [
          typeof city === "string" ? city.trim() : "",
          typeof phone === "string" ? phone.trim() : "",
          typeof pix_key === "string" ? pix_key.trim() : "",
          typeof languages === "string" ? languages.trim() : "",
          typeof specialties === "string" ? specialties.trim() : "",
          typeof bio === "string" ? bio.trim() : "",
          current.id,
        ]
      );
      const updatedUser = updatedRes.rows[0];
      const auth_token = signAuthToken(updatedUser as { id: number; email: string; role: string });
      setSessionCookie(req, res, auth_token);

      let email_notification = null;
      if (Number(updatedUser.is_verified) !== 1 && updatedUser.verification_status !== "verified") {
        const pendingInfo = await createPendingGuideApplicationAndNotify({
          user: updatedUser,
          req,
          skipApplicantEmail: false,
          experienceNote: "Solicitação de ativação do perfil de Guia Parceiro a partir de conta existente.",
        }).catch(() => null);
        email_notification = pendingInfo?.emailResult || null;
      }

      res.json({ ...updatedUser, auth_token, email_notification });
    } catch (error) {
      console.error("Erro ao ativar perfil de guia:", error);
      res.status(500).json({ error: "Erro ao ativar perfil de guia." });
    }
  });

  app.post("/api/login", async (req, res) => {
    try {
      const { email, password } = req.body || {};
      const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
      const cleanPass = typeof password === "string" ? password : "";
      if (!cleanEmail || !cleanPass) {
        return res.status(400).json({ error: "Informe e-mail e senha." });
      }
      const result = await pool.query(
        `SELECT ${SAFE_USER_RETURNING}, password FROM users WHERE LOWER(email) = $1 LIMIT 1`,
        [cleanEmail]
      );
      if (result.rows.length === 0) {
        return res.status(401).json({ error: "E-mail ou senha incorretos." });
      }
      const rawUser = result.rows[0];
      if (!verifyUserPassword(cleanPass, rawUser.password)) {
        return res.status(401).json({ error: "E-mail ou senha incorretos." });
      }
      if (!isScryptHash(rawUser.password)) {
        const upgradedHash = hashPasscodeScrypt(cleanPass);
        await pool.query("UPDATE users SET password = $1 WHERE id = $2", [upgradedHash, rawUser.id]).catch(() => {});
      }
      const user = stripPasswordField(rawUser);
      const auth_token = signAuthToken(user as { id: number; email: string; role: string });
      setSessionCookie(req, res, auth_token);
      res.json({ ...user, auth_token });
    } catch (error) {
      console.error("Erro no login:", error);
      res.status(500).json({ error: "Erro interno no servidor" });
    }
  });

  app.post("/api/admin/verify-session", async (req, res) => {
    try {
      const { email, password } = req.body || {};
      const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
      const cleanPass = typeof password === "string" ? password : "";
      if (!cleanEmail || !cleanPass) {
        return res.status(400).json({ error: "Informe o e-mail e a senha do administrador." });
      }
      const result = await pool.query(
        `SELECT ${SAFE_USER_RETURNING}, password FROM users WHERE LOWER(email) = $1 LIMIT 1`,
        [cleanEmail]
      );
      if (result.rows.length === 0) {
        return res.status(401).json({ error: "Credenciais de administrador inválidas. Verifique o e-mail e a senha." });
      }
      const rawUser = result.rows[0];
      if (!verifyUserPassword(cleanPass, rawUser.password)) {
        return res.status(401).json({ error: "Credenciais de administrador inválidas. Verifique o e-mail e a senha." });
      }
      if (rawUser.role !== "admin") {
        return res.status(403).json({
          error: "Esta conta não possui perfil de administrador. Use a aba 'Configurar Admin' para vinculá-la.",
        });
      }
      if (!isScryptHash(rawUser.password)) {
        const upgraded = hashPasscodeScrypt(cleanPass);
        await pool.query("UPDATE users SET password = $1 WHERE id = $2", [upgraded, rawUser.id]).catch(() => {});
      }
      const adminUser = stripPasswordField(rawUser);
      const auth_token = signAuthToken(adminUser as { id: number; email: string; role: string });
      setSessionCookie(req, res, auth_token);
      res.json({ ...adminUser, auth_token });
    } catch (error) {
      console.error("Erro ao verificar sessão administrativa:", error);
      res.status(500).json({ error: "Erro ao verificar sessão administrativa" });
    }
  });

  app.post("/api/register", async (req, res) => {
    const { name, email, password, role } = req.body || {};
    const cleanName = typeof name === "string" ? name.trim() : "";
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const cleanPassword = typeof password === "string" ? password : "";
    const safeRole = role === "guide" ? "guide" : "traveler";

    if (!cleanName || !cleanEmail || !cleanPassword) {
      return res.status(400).json({ error: "Nome, e-mail e senha são obrigatórios." });
    }
    if (!isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: "Informe um endereço de e-mail válido." });
    }
    if (cleanPassword.length < 6 || cleanPassword.length > 128) {
      return res.status(400).json({ error: "A senha deve ter pelo menos 6 caracteres." });
    }

    try {
      const hashedPassword = hashPasscodeScrypt(cleanPassword);
      const initialVerificationStatus = safeRole === "guide" ? "pending" : "none";
      const result = await pool.query(
        `INSERT INTO users (name, email, password, role, is_verified, verification_status) VALUES ($1, $2, $3, $4, 0, $5) RETURNING ${SAFE_USER_RETURNING}`,
        [cleanName, cleanEmail, hashedPassword, safeRole, initialVerificationStatus]
      );
      const user = result.rows[0];
      const auth_token = signAuthToken(user as { id: number; email: string; role: string });
      setSessionCookie(req, res, auth_token);
      const appBaseUrl = resolveEmailBaseUrl(req);
      const email_notification = await sendWelcomeEmail({
        userId: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: Number(user.is_verified) === 1,
        appBaseUrl,
      });
      if (safeRole === "guide") {
        await createPendingGuideApplicationAndNotify({
          user,
          req,
          skipApplicantEmail: true,
          experienceNote: "Cadastro rápido realizado como Guia na plataforma. Aguardando aprovação.",
        }).catch(() => undefined);
      }
      res.json({ ...user, auth_token, email_notification });
    } catch (error: any) {
      if (error.code === "23505") {
        res.status(400).json({ error: "E-mail já cadastrado na plataforma." });
      } else {
        console.error("Erro no registro:", error);
        res.status(500).json({ error: "Internal server error" });
      }
    }
  });

  app.post("/api/auth/social", async (req, res) => {
    const { name, email, role, provider, avatar } = req.body || {};
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: "E-mail válido é obrigatório para autenticação" });
    }
    const allowedProviders = new Set(["google", "apple", "facebook", "social"]);
    const safeProvider = allowedProviders.has(String(provider)) ? String(provider) : "social";
    const requestedRole = role === "guide" ? "guide" : "traveler";

    try {
      const existing = await pool.query(`SELECT ${SAFE_USER_RETURNING} FROM users WHERE LOWER(email) = $1`, [cleanEmail]);
      if (existing.rows.length > 0) {
        let user = existing.rows[0];
        if (user.role === "admin") {
          return res.status(403).json({ error: "Use e-mail e senha para contas administrativas." });
        }
        if (user.provider === "local" || !user.provider) {
          return res.status(409).json({
            error: "Este e-mail já possui conta com senha. Entre usando seu e-mail e senha.",
          });
        }
        const shouldUpgradeToGuide = requestedRole === "guide" && user.role === "traveler";
        if ((avatar && !user.avatar) || !user.provider || shouldUpgradeToGuide) {
          const updateRes = await pool.query(
            `UPDATE users
             SET avatar = COALESCE(NULLIF(avatar, ''), $1),
                 provider = COALESCE(NULLIF(provider, ''), $2),
                 role = CASE WHEN $3 = 'guide' AND role = 'traveler' THEN 'guide' ELSE role END,
                 verification_status = CASE
                   WHEN $3 = 'guide' AND role = 'traveler' AND COALESCE(is_verified, 0) != 1 THEN 'pending'
                   ELSE verification_status
                 END
             WHERE id = $4
             RETURNING ${SAFE_USER_RETURNING}`,
            [avatar || "", safeProvider, requestedRole, user.id]
          );
          user = updateRes.rows[0];
        }
        if (shouldUpgradeToGuide && Number(user.is_verified) !== 1 && user.verification_status !== "verified") {
          await createPendingGuideApplicationAndNotify({
            user,
            req,
            skipApplicantEmail: false,
            experienceNote: `Cadastro social (${safeProvider}) convertido para Guia Parceiro. Aguardando aprovação.`,
          }).catch(() => undefined);
        }
        const auth_token = signAuthToken(user as { id: number; email: string; role: string });
        setSessionCookie(req, res, auth_token);
        return res.json({ ...user, auth_token });
      }

      // If user does not exist, create new user with chosen role
      const userName = (typeof name === "string" && name.trim()) || cleanEmail.split("@")[0];
      const dummyPassword = hashPasscodeScrypt(`oauth_${safeProvider}_${crypto.randomBytes(20).toString("hex")}`);
      const initialVerificationStatus = requestedRole === "guide" ? "pending" : "none";
      const result = await pool.query(
        `INSERT INTO users (name, email, password, role, provider, avatar, is_verified, verification_status) VALUES ($1, $2, $3, $4, $5, $6, 0, $7) RETURNING ${SAFE_USER_RETURNING}`,
        [userName, cleanEmail, dummyPassword, requestedRole, safeProvider, avatar || "", initialVerificationStatus]
      );

      const newUser = result.rows[0];
      const auth_token = signAuthToken(newUser as { id: number; email: string; role: string });
      setSessionCookie(req, res, auth_token);
      const appBaseUrl = resolveEmailBaseUrl(req);
      const email_notification = await sendWelcomeEmail({
        userId: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        isVerified: Number(newUser.is_verified) === 1,
        appBaseUrl,
      });
      if (requestedRole === "guide") {
        await createPendingGuideApplicationAndNotify({
          user: newUser,
          req,
          skipApplicantEmail: true,
          experienceNote: `Cadastro social (${safeProvider}) realizado como Guia. Aguardando aprovação.`,
        }).catch(() => undefined);
      }

      res.json({ ...newUser, auth_token, email_notification });
    } catch (error: any) {
      console.error("Erro na autenticação social:", error);
      res.status(500).json({ error: "Erro interno no servidor ao processar autenticação social" });
    }
  });

  app.get("/api/auth/facebook/url", (req, res) => {
    const appId = (process.env.FACEBOOK_APP_ID || "").trim();
    const appSecret = (process.env.FACEBOOK_APP_SECRET || "").trim();
    const role = req.query.role === "guide" ? "guide" : "traveler";
    const appOrigin = resolveAppOrigin(req, req.query.origin);
    const redirectUri = `${appOrigin}/auth/facebook/callback`;

    if (!appId || !appSecret) {
      return res.json({
        configured: false,
        redirect_uri: redirectUri,
      });
    }

    const state = signOAuthState({ role, redirectUri, origin: appOrigin });
    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: redirectUri,
      state,
      scope: "email,public_profile",
      response_type: "code",
    });

    res.json({
      configured: true,
      url: `https://www.facebook.com/v20.0/dialog/oauth?${params.toString()}`,
      redirect_uri: redirectUri,
    });
  });

  const handleFacebookCallback = async (req: express.Request, res: express.Response) => {
    const renderPopupResult = (payload: Record<string, unknown>, statusMessage: string) => {
      const safeJson = serializeScriptJson(payload);
      const safeMsg = escapeHtml(statusMessage);
      return res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").send(`<!doctype html>
<html lang="pt-BR">
  <head><meta charset="utf-8"><title>Facebook Login · travelSguide</title></head>
  <body style="font-family: sans-serif; padding: 32px; text-align: center; color: #18181b;">
    <p>${safeMsg}</p>
    <script>
      (function () {
        var payload = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(payload, '*');
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`);
    };

    try {
      const fbError = typeof req.query.error === "string" ? req.query.error : "";
      if (fbError) {
        const desc = typeof req.query.error_description === "string" ? req.query.error_description : "Autenticação cancelada no Facebook.";
        return renderPopupResult(
          { type: "FACEBOOK_OAUTH_ERROR", error: desc },
          "Autenticação cancelada. Você pode fechar esta janela."
        );
      }

      const code = typeof req.query.code === "string" ? req.query.code : "";
      const verifiedState = verifyOAuthState(req.query.state);
      if (!code || !verifiedState) {
        return renderPopupResult(
          { type: "FACEBOOK_OAUTH_ERROR", error: "Sessão OAuth inválida ou expirada. Tente novamente." },
          "Sessão expirada. Feche esta janela e tente novamente."
        );
      }

      const appId = (process.env.FACEBOOK_APP_ID || "").trim();
      const appSecret = (process.env.FACEBOOK_APP_SECRET || "").trim();
      if (!appId || !appSecret) {
        return renderPopupResult(
          { type: "FACEBOOK_OAUTH_ERROR", error: "Credenciais do aplicativo Facebook não configuradas no servidor." },
          "Integração Facebook não configurada no servidor."
        );
      }

      const tokenParams = new URLSearchParams({
        client_id: appId,
        redirect_uri: verifiedState.redirectUri,
        client_secret: appSecret,
        code,
      });

      const tokenRes = await fetch(`https://graph.facebook.com/v20.0/oauth/access_token?${tokenParams.toString()}`);
      const tokenData: any = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok || !tokenData.access_token) {
        return renderPopupResult(
          { type: "FACEBOOK_OAUTH_ERROR", error: tokenData?.error?.message || "Falha ao trocar código de autorização do Facebook." },
          "Não foi possível concluir a autenticação com o Facebook."
        );
      }

      const profileRes = await fetch("https://graph.facebook.com/v20.0/me?fields=id,name,email,picture.type(large)", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const profile: any = await profileRes.json().catch(() => ({}));
      if (!profileRes.ok || !profile?.id) {
        return renderPopupResult(
          { type: "FACEBOOK_OAUTH_ERROR", error: "Não foi possível obter os dados básicos da conta Facebook." },
          "Falha ao ler perfil do Facebook."
        );
      }

      const fbEmail = typeof profile.email === "string" ? profile.email.trim().toLowerCase() : "";
      if (!fbEmail || !isValidEmail(fbEmail)) {
        return renderPopupResult(
          {
            type: "FACEBOOK_OAUTH_ERROR",
            error: "Sua conta do Facebook não forneceu um e-mail válido. Autorize a permissão de e-mail ou utilize outro método.",
          },
          "E-mail não compartilhado pelo Facebook."
        );
      }

      const fbName = (typeof profile.name === "string" && profile.name.trim()) || fbEmail.split("@")[0];
      const fbAvatar = typeof profile?.picture?.data?.url === "string" ? profile.picture.data.url : "";

      const existing = await pool.query(`SELECT ${SAFE_USER_RETURNING} FROM users WHERE LOWER(email) = $1`, [fbEmail]);
      let connectedUser: any;
      let email_notification: any = null;

      if (existing.rows.length > 0) {
        connectedUser = existing.rows[0];
        if (connectedUser.role === "admin") {
          return renderPopupResult(
            { type: "FACEBOOK_OAUTH_ERROR", error: "Use e-mail e senha para contas administrativas." },
            "Acesso não permitido por login social."
          );
        }
        const upgradeRole = verifiedState.role === "guide" && connectedUser.role === "traveler";
        if ((fbAvatar && !connectedUser.avatar) || !connectedUser.provider || upgradeRole) {
          const upd = await pool.query(
            `UPDATE users
             SET avatar = COALESCE(NULLIF(avatar, ''), $1),
                 provider = COALESCE(NULLIF(provider, ''), 'facebook'),
                 role = CASE WHEN $2 = 'guide' AND role = 'traveler' THEN 'guide' ELSE role END,
                 verification_status = CASE
                   WHEN $2 = 'guide' AND role = 'traveler' AND COALESCE(is_verified, 0) != 1 THEN 'pending'
                   ELSE verification_status
                 END
             WHERE id = $3
             RETURNING ${SAFE_USER_RETURNING}`,
            [fbAvatar, verifiedState.role, connectedUser.id]
          );
          connectedUser = upd.rows[0];
        }
        if (upgradeRole && Number(connectedUser.is_verified) !== 1 && connectedUser.verification_status !== "verified") {
          await createPendingGuideApplicationAndNotify({
            user: connectedUser,
            req,
            skipApplicantEmail: false,
            experienceNote: "Cadastro via Facebook OAuth convertido para Guia. Aguardando aprovação.",
          }).catch(() => undefined);
        }
      } else {
        const dummyPassword = hashPasscodeScrypt(`oauth_facebook_${crypto.randomBytes(24).toString("hex")}`);
        const initialVerificationStatus = verifiedState.role === "guide" ? "pending" : "none";
        const insertRes = await pool.query(
          `INSERT INTO users (name, email, password, role, provider, avatar, is_verified, verification_status) VALUES ($1, $2, $3, $4, 'facebook', $5, 0, $6) RETURNING ${SAFE_USER_RETURNING}`,
          [fbName, fbEmail, dummyPassword, verifiedState.role, fbAvatar, initialVerificationStatus]
        );
        connectedUser = insertRes.rows[0];
        email_notification = await sendWelcomeEmail({
          userId: connectedUser.id,
          name: connectedUser.name,
          email: connectedUser.email,
          role: connectedUser.role,
          isVerified: Number(connectedUser.is_verified) === 1,
          appBaseUrl: resolveEmailBaseUrl(req),
        });
        if (verifiedState.role === "guide") {
          await createPendingGuideApplicationAndNotify({
            user: connectedUser,
            req,
            skipApplicantEmail: true,
            experienceNote: "Cadastro via Facebook OAuth realizado como Guia. Aguardando aprovação.",
          }).catch(() => undefined);
        }
      }

      const auth_token = signAuthToken(connectedUser as { id: number; email: string; role: string });
      setSessionCookie(req, res, auth_token);

      return renderPopupResult(
        {
          type: "FACEBOOK_OAUTH_SUCCESS",
          user: connectedUser,
          auth_token,
          email_notification,
        },
        "Conta Facebook conectada com sucesso! Redirecionando..."
      );
    } catch (error) {
      console.error("Erro no callback Facebook OAuth:", error);
      return renderPopupResult(
        { type: "FACEBOOK_OAUTH_ERROR", error: "Erro interno ao conectar conta do Facebook." },
        "Erro interno ao processar autenticação."
      );
    }
  };

  app.get(["/auth/facebook/callback", "/auth/facebook/callback/"], handleFacebookCallback);

  app.get("/api/tours", async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT 
          tours.*, 
          users.name as guide_name,
          users.is_verified,
          users.pix_key as guide_pix_key,
          users.avatar as guide_avatar,
          users.cadastur as guide_cadastur,
          users.city as guide_city,
          COALESCE(ROUND(AVG(reviews.rating)::numeric, 1), 0)::float as rating,
          COUNT(reviews.id)::int as review_count
        FROM tours 
        JOIN users ON tours.guide_id = users.id
        LEFT JOIN reviews ON tours.id = reviews.tour_id
        GROUP BY tours.id, users.name, users.is_verified, users.pix_key, users.avatar, users.cadastur, users.city
        ORDER BY tours.id DESC
      `);
      const tours = result.rows.map((t) => ({
        ...t,
        price: parseFloat(t.price),
        rating: parseFloat(t.rating) || 0,
        review_count: parseInt(t.review_count, 10) || 0,
      }));
      res.json(tours);
    } catch (error) {
      console.error("Erro ao listar passeios:", error);
      res.status(500).json({ error: "Erro ao buscar passeios" });
    }
  });

  app.get("/api/tours/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(`
        SELECT 
          tours.*, 
          users.name as guide_name,
          users.is_verified,
          users.pix_key as guide_pix_key,
          users.avatar as guide_avatar,
          users.cadastur as guide_cadastur,
          users.city as guide_city,
          COALESCE(ROUND(AVG(reviews.rating)::numeric, 1), 0)::float as rating,
          COUNT(reviews.id)::int as review_count
        FROM tours 
        JOIN users ON tours.guide_id = users.id
        LEFT JOIN reviews ON tours.id = reviews.tour_id
        WHERE tours.id = $1
        GROUP BY tours.id, users.name, users.is_verified, users.pix_key, users.avatar, users.cadastur, users.city
      `, [id]);

      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Passeio não encontrado" });
      }
      const tour = result.rows[0];
      res.json({
        ...tour,
        price: parseFloat(tour.price),
        rating: parseFloat(tour.rating) || 0,
        review_count: parseInt(tour.review_count, 10) || 0,
      });
    } catch (error: any) {
      console.error("Erro ao buscar passeio:", error);
      res.status(500).json({ error: "Erro interno no servidor ao buscar passeio" });
    }
  });

  app.post("/api/tours", requireAuth, async (req, res) => {
    try {
      const authUser = (req as any).authUser as { id: number; email: string; role: string };
      if (authUser.role !== "guide" && authUser.role !== "admin") {
        return res.status(403).json({ error: "Apenas contas de Guia Parceiro podem cadastrar passeios." });
      }

      const {
        guide_id, title, description, price, location, address, lat, lng,
        available_dates, available_times, image_url, itinerary_details,
        category, duration, difficulty, max_group_size, tour_languages,
        cancellation_policy, accessibility_info
      } = req.body || {};

      const cleanTitle = typeof title === "string" ? title.trim() : "";
      const cleanLocation = typeof location === "string" ? location.trim() : "";
      const parsedPrice = Number(price);

      if (!cleanTitle || !cleanLocation || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        return res.status(400).json({ error: "Título, localização e preço válido são obrigatórios." });
      }

      // Default fallback scenic image if none provided
      const defaultImg =
        typeof image_url === "string" && image_url.trim() !== ""
          ? image_url.trim()
          : `/uploads/praia_aguas_cristalinas.jpg`;

      const tourAddress = typeof address === "string" && address.trim() !== "" ? address.trim() : cleanLocation;
      const tourLat = lat !== undefined && lat !== null && lat !== "" ? Number(lat) : null;
      const tourLng = lng !== undefined && lng !== null && lng !== "" ? Number(lng) : null;

      let itineraryObj: any = null;
      if (itinerary_details) {
        itineraryObj = typeof itinerary_details === "string" ? (() => { try { return JSON.parse(itinerary_details); } catch { return null; } })() : itinerary_details;
      }
      const serializedItinerary = itinerary_details
        ? (typeof itinerary_details === "string" ? itinerary_details : JSON.stringify(itinerary_details))
        : null;

      const resolvedDuration = duration || itineraryObj?.duration || null;
      const resolvedDifficulty = difficulty || itineraryObj?.difficulty || null;
      const resolvedMaxGroup = max_group_size !== undefined && max_group_size !== null && max_group_size !== ""
        ? Number(max_group_size)
        : (itineraryObj?.max_group_size ? Number(itineraryObj.max_group_size) : null);

      const targetGuideId =
        authUser.role === "admin" && guide_id && Number.isInteger(Number(guide_id))
          ? Number(guide_id)
          : Number(authUser.id);

      const guideRes = await pool.query(
        "SELECT id, name, role, is_verified, verification_status, pix_key, avatar, cadastur, city FROM users WHERE id = $1",
        [targetGuideId]
      );
      if (guideRes.rows.length === 0) {
        return res.status(401).json({ error: "Conta de guia não encontrada. Por favor, faça login novamente." });
      }
      const guide = guideRes.rows[0];
      if (guide.role !== "guide" && authUser.role !== "admin") {
        return res.status(403).json({ error: "Sua conta precisa estar configurada como Guia para criar passeios." });
      }
      const isGuideApproved = Number(guide.is_verified) === 1 || guide.verification_status === "verified";
      if (authUser.role !== "admin" && !isGuideApproved) {
        return res.status(403).json({
          error: "Seu cadastro como guia ainda aguarda aprovação do administrador para liberar a criação de passeios.",
          approval_required: true,
          verification_status: guide.verification_status || "pending",
        });
      }

      const result = await pool.query(
        `INSERT INTO tours (
           guide_id, title, description, price, location, address, lat, lng,
           available_dates, available_times, image_url, category, duration, difficulty,
           max_group_size, tour_languages, cancellation_policy, accessibility_info, itinerary_details
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
         RETURNING *`,
        [
          guide.id, cleanTitle, description || "", parsedPrice, cleanLocation, tourAddress, tourLat, tourLng,
          available_dates || "", available_times || "", defaultImg, category || null,
          resolvedDuration, resolvedDifficulty, resolvedMaxGroup, tour_languages || null,
          cancellation_policy || null, accessibility_info || null, serializedItinerary
        ]
      );

      const createdTour = result.rows[0];

      const newTour = {
        ...createdTour,
        price: parseFloat(createdTour.price),
        guide_name: guide.name || "",
        is_verified: guide.is_verified || 0,
        guide_pix_key: guide.pix_key || null,
        guide_avatar: guide.avatar || null,
        guide_cadastur: guide.cadastur || null,
        guide_city: guide.city || null,
        rating: 0,
        review_count: 0,
      };

      res.status(201).json({ id: createdTour.id, tour: newTour, message: "Passeio cadastrado com sucesso!" });
    } catch (error: any) {
      console.error("Erro ao cadastrar passeio:", error);
      res.status(500).json({ error: "Erro interno no servidor ao cadastrar passeio." });
    }
  });

  app.put("/api/tours/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const authUser = (req as any).authUser as { id: number; email: string; role: string };
      const isAdminRequest = authUser.role === "admin";
      const {
        guide_id, title, description, price, location, address, lat, lng,
        available_dates, available_times, image_url, itinerary_details,
        category, duration, difficulty, max_group_size, tour_languages,
        cancellation_policy, accessibility_info
      } = req.body || {};

      const tourRes = await pool.query("SELECT * FROM tours WHERE id = $1", [id]);
      if (tourRes.rows.length === 0) {
        return res.status(404).json({ error: "Passeio não encontrado." });
      }
      const tour = tourRes.rows[0];

      if (!isAdminRequest && Number(tour.guide_id) !== Number(authUser.id)) {
        return res.status(403).json({ error: "Você não tem permissão para editar este passeio." });
      }

      let nextGuideId = tour.guide_id;
      if (isAdminRequest && guide_id && Number(guide_id) !== Number(tour.guide_id)) {
        const gCheck = await pool.query("SELECT id FROM users WHERE id = $1", [Number(guide_id)]);
        if (gCheck.rows.length > 0) {
          nextGuideId = gCheck.rows[0].id;
        }
      }

      const updatedImg = image_url && image_url.trim() !== "" ? image_url.trim() : tour.image_url;
      const updatedAddress = address !== undefined ? address : (tour.address || tour.location);
      const updatedLat = lat !== undefined ? (lat !== null && lat !== "" ? Number(lat) : null) : tour.lat;
      const updatedLng = lng !== undefined ? (lng !== null && lng !== "" ? Number(lng) : null) : tour.lng;
      const updatedItinerary = itinerary_details !== undefined
        ? (itinerary_details ? (typeof itinerary_details === "string" ? itinerary_details : JSON.stringify(itinerary_details)) : null)
        : tour.itinerary_details;

      let itineraryObj: any = null;
      if (itinerary_details && typeof itinerary_details === "object") {
        itineraryObj = itinerary_details;
      } else if (typeof updatedItinerary === "string") {
        try { itineraryObj = JSON.parse(updatedItinerary); } catch { itineraryObj = null; }
      }

      const updatedCategory = category !== undefined ? category : tour.category;
      const updatedTimes = available_times !== undefined ? available_times : tour.available_times;
      const updatedDuration = duration !== undefined ? duration : (itineraryObj?.duration || tour.duration);
      const updatedDifficulty = difficulty !== undefined ? difficulty : (itineraryObj?.difficulty || tour.difficulty);
      const updatedMaxGroup = max_group_size !== undefined
        ? (max_group_size !== null && max_group_size !== "" ? Number(max_group_size) : null)
        : (itineraryObj?.max_group_size ? Number(itineraryObj.max_group_size) : tour.max_group_size);
      const updatedLanguages = tour_languages !== undefined ? tour_languages : tour.tour_languages;
      const updatedCancel = cancellation_policy !== undefined ? cancellation_policy : tour.cancellation_policy;
      const updatedAccess = accessibility_info !== undefined ? accessibility_info : tour.accessibility_info;

      await pool.query(
        `UPDATE tours 
         SET guide_id = $1, title = $2, description = $3, price = $4, location = $5, address = $6, lat = $7, lng = $8,
             available_dates = $9, available_times = $10, image_url = $11, category = $12, duration = $13,
             difficulty = $14, max_group_size = $15, tour_languages = $16, cancellation_policy = $17,
             accessibility_info = $18, itinerary_details = $19
         WHERE id = $20`,
        [
          nextGuideId,
          title || tour.title,
          description !== undefined ? description : tour.description,
          price !== undefined ? Number(price) : tour.price,
          location || tour.location,
          updatedAddress,
          updatedLat,
          updatedLng,
          available_dates !== undefined ? available_dates : tour.available_dates,
          updatedTimes,
          updatedImg,
          updatedCategory,
          updatedDuration,
          updatedDifficulty,
          updatedMaxGroup,
          updatedLanguages,
          updatedCancel,
          updatedAccess,
          updatedItinerary,
          id,
        ]
      );

      const updatedRes = await pool.query(
        `SELECT tours.*, users.name as guide_name, users.is_verified,
                users.pix_key as guide_pix_key, users.avatar as guide_avatar,
                users.cadastur as guide_cadastur, users.city as guide_city,
                COALESCE(ROUND(AVG(reviews.rating)::numeric, 1), 0)::float as rating,
                COUNT(reviews.id)::int as review_count
         FROM tours
         LEFT JOIN users ON tours.guide_id = users.id
         LEFT JOIN reviews ON tours.id = reviews.tour_id
         WHERE tours.id = $1
         GROUP BY tours.id, users.name, users.is_verified, users.pix_key, users.avatar, users.cadastur, users.city`,
        [id]
      );

      const updatedTour = updatedRes.rows[0];
      res.json({
        success: true,
        tour: {
          ...updatedTour,
          price: parseFloat(updatedTour.price),
          rating: parseFloat(updatedTour.rating) || 0,
          review_count: parseInt(updatedTour.review_count, 10) || 0,
        },
        message: "Passeio atualizado com sucesso!",
      });
    } catch (error: any) {
      console.error("Erro ao atualizar passeio:", error);
      res.status(500).json({ error: "Erro interno no servidor ao atualizar passeio." });
    }
  });

  app.delete("/api/tours/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const authUser = (req as any).authUser as { id: number; email: string; role: string };
      const isAdminRequest = authUser.role === "admin";

      const tourRes = await pool.query("SELECT * FROM tours WHERE id = $1", [id]);
      if (tourRes.rows.length === 0) {
        return res.status(404).json({ error: "Passeio não encontrado." });
      }
      const tour = tourRes.rows[0];

      if (!isAdminRequest && Number(tour.guide_id) !== Number(authUser.id)) {
        return res.status(403).json({ error: "Você não tem permissão para excluir este passeio." });
      }

      await pool.query("DELETE FROM tours WHERE id = $1", [id]);
      res.json({ success: true, message: "Passeio removido com sucesso!" });
    } catch (error: any) {
      console.error("Erro ao excluir passeio:", error);
      res.status(500).json({ error: "Erro interno no servidor ao excluir passeio." });
    }
  });

  app.post("/api/bookings", async (req, res) => {
    try {
      const { tour_id, traveler_id, amount, dependents, tour_date, tour_time, receipt_info } = req.body;

      if (!traveler_id) {
        return res.status(401).json({ error: "É necessário estar autenticado para realizar uma reserva." });
      }

      if (!tour_date) {
        return res.status(400).json({ error: "É obrigatório selecionar uma data para o passeio." });
      }

      if (!tour_time) {
        return res.status(400).json({ error: "É obrigatório selecionar um horário para o passeio." });
      }

      // Validate time range: 07:00 to 17:30
      const [hourStr, minStr] = tour_time.split(":");
      const h = parseInt(hourStr, 10);
      const m = parseInt(minStr || "0", 10);
      const totalMinutes = h * 60 + m;

      if (isNaN(totalMinutes) || totalMinutes < 7 * 60 || totalMinutes > 17 * 60 + 30) {
        return res.status(400).json({
          error: "Horário não permitido. A plataforma permite reservas de passeios exclusivamente das 07:00 às 17:30.",
        });
      }

      const travelerRes = await pool.query("SELECT id FROM users WHERE id = $1", [Number(traveler_id)]);
      if (travelerRes.rows.length === 0) {
        return res.status(401).json({ error: "Usuário não encontrado. Por favor, entre na sua conta novamente." });
      }

      const tourRes = await pool.query("SELECT id FROM tours WHERE id = $1", [Number(tour_id)]);
      if (tourRes.rows.length === 0) {
        return res.status(404).json({ error: "Passeio não encontrado." });
      }

      // Fee logic: 10% first 3 months, then 15%
      const launchDate = new Date("2024-01-01");
      const now = new Date();
      const diffMonths = (now.getFullYear() - launchDate.getFullYear()) * 12 + (now.getMonth() - launchDate.getMonth());

      const feePercent = diffMonths < 3 ? 0.1 : 0.15;
      const feeAmount = Number(amount) * feePercent;
      const numDependents = Math.max(0, parseInt(dependents, 10) || 0);

      const result = await pool.query(
        `INSERT INTO bookings (tour_id, traveler_id, status, amount, fee_amount, dependents, tour_date, tour_time, receipt_info, payment_status)
         VALUES ($1, $2, 'pending', $3, $4, $5, $6, $7, $8, 'pending_verification')
         RETURNING id`,
        [tour_id, traveler_id, Number(amount), feeAmount, numDependents, tour_date, tour_time, receipt_info || "Pix informado"]
      );

      const bookingId = Number(result.rows[0].id);
      const email_notification = await sendPurchaseConfirmationEmails(bookingId, "received").catch((mailErr) => {
        console.error("Erro ao disparar notificação de compra recebida:", mailErr);
        return null;
      });

      res.json({
        id: bookingId,
        feePercent: feePercent * 100,
        email_notification,
      });
    } catch (error) {
      console.error("Erro ao criar reserva:", error);
      res.status(500).json({ error: "Erro interno no servidor ao criar reserva." });
    }
  });

  app.post("/api/bookings/:id/confirm-payment", async (req, res) => {
    try {
      const bookingId = Number(req.params.id);
      if (!Number.isInteger(bookingId) || bookingId <= 0) {
        return res.status(400).json({ error: "Identificador de reserva inválido." });
      }
      const { receipt_info } = req.body || {};
      const cleanReceipt =
        typeof receipt_info === "string" && receipt_info.trim()
          ? receipt_info.trim().slice(0, 500)
          : "Pix informado pelo viajante";

      const updated = await pool.query(
        "UPDATE bookings SET receipt_info = $1, payment_status = 'pending_verification' WHERE id = $2 RETURNING id",
        [cleanReceipt, bookingId]
      );
      if (updated.rows.length === 0) {
        return res.status(404).json({ error: "Reserva não encontrada." });
      }

      const email_notification = await sendPurchaseConfirmationEmails(bookingId, "received").catch((mailErr) => {
        console.error("Erro ao disparar notificação de confirmação Pix:", mailErr);
        return null;
      });

      res.json({ success: true, email_notification });
    } catch (error) {
      console.error("Erro ao confirmar pagamento:", error);
      res.status(500).json({ error: "Erro interno ao confirmar pagamento" });
    }
  });

  app.get("/api/bookings", async (req, res) => {
    try {
      const { traveler_id, guide_id } = req.query;
      let query = `
        SELECT 
          bookings.*, 
          tours.title as tour_title, 
          tours.location as tour_location,
          tours.image_url as tour_image_url,
          traveler.name as traveler_name, 
          traveler.email as traveler_email,
          guide.name as guide_name,
          guide.id as guide_id,
          guide.pix_key as guide_pix_key,
          guide.avatar as guide_avatar
        FROM bookings
        JOIN tours ON bookings.tour_id = tours.id
        JOIN users as traveler ON bookings.traveler_id = traveler.id
        JOIN users as guide ON tours.guide_id = guide.id
      `;
      const params: any[] = [];
      if (traveler_id) {
        params.push(Number(traveler_id));
        query += ` WHERE bookings.traveler_id = $${params.length}`;
      } else if (guide_id) {
        params.push(Number(guide_id));
        query += ` WHERE tours.guide_id = $${params.length}`;
      }
      query += ` ORDER BY bookings.created_at DESC`;

      const result = await pool.query(query, params);
      const bookings = result.rows.map((b) => ({
        ...b,
        amount: parseFloat(b.amount),
        fee_amount: parseFloat(b.fee_amount),
      }));
      res.json(bookings);
    } catch (error) {
      console.error("Erro ao buscar reservas:", error);
      res.status(500).json({ error: "Erro ao buscar reservas" });
    }
  });

  app.get("/api/admin/bookings", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT 
          bookings.*, 
          tours.title as tour_title, 
          tours.location as tour_location,
          tours.image_url as tour_image_url,
          traveler.name as traveler_name, 
          traveler.email as traveler_email,
          guide.name as guide_name,
          guide.id as guide_id,
          guide.pix_key as guide_pix_key,
          guide.avatar as guide_avatar
        FROM bookings
        JOIN tours ON bookings.tour_id = tours.id
        JOIN users as traveler ON bookings.traveler_id = traveler.id
        JOIN users as guide ON tours.guide_id = guide.id
        ORDER BY bookings.created_at DESC
      `);
      const bookings = result.rows.map((b) => ({
        ...b,
        amount: parseFloat(b.amount),
        fee_amount: parseFloat(b.fee_amount),
      }));
      res.json(bookings);
    } catch (error) {
      console.error("Erro ao buscar bookings admin:", error);
      res.status(500).json({ error: "Erro ao buscar reservas" });
    }
  });

  app.post("/api/admin/bookings", requireAdmin, async (req, res) => {
    try {
      const {
        tour_id, traveler_id, amount, dependents, tour_date, tour_time,
        status, payment_status, receipt_info
      } = req.body || {};

      const tid = Number(tour_id);
      const uid = Number(traveler_id);
      const numAmount = Number(amount);
      if (!Number.isInteger(tid) || tid <= 0 || !Number.isInteger(uid) || uid <= 0 || isNaN(numAmount) || numAmount <= 0) {
        return res.status(400).json({ error: "Informe passeio, viajante e valor válido." });
      }
      if (!tour_date || !tour_time) {
        return res.status(400).json({ error: "Informe data e horário da reserva." });
      }

      const tourCheck = await pool.query("SELECT id FROM tours WHERE id = $1", [tid]);
      if (tourCheck.rows.length === 0) return res.status(404).json({ error: "Passeio não encontrado." });
      const userCheck = await pool.query("SELECT id FROM users WHERE id = $1", [uid]);
      if (userCheck.rows.length === 0) return res.status(404).json({ error: "Viajante não encontrado." });

      const allowedStatuses = new Set(["pending", "authorized", "canceled"]);
      const allowedPayStatuses = new Set(["pending", "pending_verification", "paid", "rejected"]);
      const safeStatus = allowedStatuses.has(String(status)) ? String(status) : "pending";
      const safePayStatus = allowedPayStatuses.has(String(payment_status))
        ? String(payment_status)
        : (safeStatus === "authorized" ? "paid" : safeStatus === "canceled" ? "rejected" : "pending_verification");
      const feeAmount = Number((numAmount * 0.15).toFixed(2));
      const numDeps = Math.max(0, parseInt(String(dependents || "0"), 10) || 0);

      const ins = await pool.query(
        `INSERT INTO bookings (
           tour_id, traveler_id, status, amount, fee_amount, dependents, tour_date, tour_time,
           receipt_info, payment_status, payment_confirmed_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CASE WHEN $10 = 'paid' THEN CURRENT_TIMESTAMP ELSE NULL END)
         RETURNING id`,
        [
          tid, uid, safeStatus, numAmount, feeAmount, numDeps,
          String(tour_date).trim(), String(tour_time).trim(),
          receipt_info ? String(receipt_info).trim() : "Registrado pelo Administrador",
          safePayStatus,
        ]
      );

      const newBookingId = Number(ins.rows[0].id);
      const booking = await fetchJoinedBookingById(newBookingId);
      let email_notification = null;
      if (safeStatus === "authorized" || safePayStatus === "paid") {
        email_notification = await sendPurchaseConfirmationEmails(newBookingId, "confirmed").catch((mailErr) => {
          console.error("Erro ao enviar confirmação de compra criada pelo admin:", mailErr);
          return null;
        });
      }
      res.status(201).json({ success: true, booking, email_notification });
    } catch (error) {
      console.error("Erro ao criar reserva no admin:", error);
      res.status(500).json({ error: "Erro ao cadastrar reserva" });
    }
  });

  app.put("/api/admin/bookings/:id", requireAdmin, async (req, res) => {
    try {
      const bookingId = Number(req.params.id);
      if (!Number.isInteger(bookingId) || bookingId <= 0) {
        return res.status(400).json({ error: "Identificador de reserva inválido." });
      }
      const existing = await pool.query("SELECT * FROM bookings WHERE id = $1", [bookingId]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Reserva não encontrada." });
      }
      const cur = existing.rows[0];
      const {
        tour_id, traveler_id, amount, dependents, tour_date, tour_time,
        status, payment_status, receipt_info
      } = req.body || {};

      const nextTourId = tour_id !== undefined ? Number(tour_id) : Number(cur.tour_id);
      const nextTravelerId = traveler_id !== undefined ? Number(traveler_id) : Number(cur.traveler_id);
      const nextAmount = amount !== undefined ? Number(amount) : parseFloat(cur.amount);
      if (isNaN(nextAmount) || nextAmount <= 0) {
        return res.status(400).json({ error: "Valor da reserva inválido." });
      }
      const nextFee = amount !== undefined ? Number((nextAmount * 0.15).toFixed(2)) : parseFloat(cur.fee_amount);
      const nextDeps = dependents !== undefined ? Math.max(0, parseInt(String(dependents), 10) || 0) : cur.dependents;
      const nextDate = tour_date !== undefined ? String(tour_date).trim() : cur.tour_date;
      const nextTime = tour_time !== undefined ? String(tour_time).trim() : cur.tour_time;
      const allowedStatuses = new Set(["pending", "authorized", "canceled"]);
      const allowedPayStatuses = new Set(["pending", "pending_verification", "paid", "rejected"]);
      const nextStatus = status !== undefined && allowedStatuses.has(String(status)) ? String(status) : cur.status;
      const nextPayStatus = payment_status !== undefined && allowedPayStatuses.has(String(payment_status))
        ? String(payment_status)
        : cur.payment_status;
      const nextReceipt = receipt_info !== undefined ? String(receipt_info).trim() : cur.receipt_info;

      await pool.query(
        `UPDATE bookings
         SET tour_id = $1, traveler_id = $2, status = $3, payment_status = $4,
             amount = $5, fee_amount = $6, dependents = $7, tour_date = $8, tour_time = $9,
             receipt_info = $10,
             payment_confirmed_at = CASE WHEN $4 = 'paid' AND payment_confirmed_at IS NULL THEN CURRENT_TIMESTAMP ELSE payment_confirmed_at END
         WHERE id = $11`,
        [nextTourId, nextTravelerId, nextStatus, nextPayStatus, nextAmount, nextFee, nextDeps, nextDate, nextTime, nextReceipt, bookingId]
      );

      const becameConfirmed =
        (nextStatus === "authorized" || nextPayStatus === "paid") &&
        cur.status !== "authorized" &&
        cur.payment_status !== "paid";
      let email_notification = null;
      if (becameConfirmed) {
        email_notification = await sendPurchaseConfirmationEmails(bookingId, "confirmed").catch((mailErr) => {
          console.error("Erro ao enviar confirmação de compra atualizada pelo admin:", mailErr);
          return null;
        });
      }

      const booking = await fetchJoinedBookingById(bookingId);
      res.json({ success: true, booking, email_notification });
    } catch (error) {
      console.error("Erro ao atualizar reserva no admin:", error);
      res.status(500).json({ error: "Erro ao atualizar reserva" });
    }
  });

  app.delete("/api/admin/bookings/:id", requireAdmin, async (req, res) => {
    try {
      const bookingId = Number(req.params.id);
      if (!Number.isInteger(bookingId) || bookingId <= 0) {
        return res.status(400).json({ error: "Identificador de reserva inválido." });
      }
      const deleted = await pool.query("DELETE FROM bookings WHERE id = $1 RETURNING id", [bookingId]);
      if (deleted.rows.length === 0) {
        return res.status(404).json({ error: "Reserva não encontrada." });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao excluir reserva no admin:", error);
      res.status(500).json({ error: "Erro ao excluir reserva" });
    }
  });

  app.post("/api/admin/authorize/:id", requireAdmin, async (req, res) => {
    try {
      const bookingId = Number(req.params.id);
      if (!Number.isInteger(bookingId) || bookingId <= 0) {
        return res.status(400).json({ error: "Identificador de reserva inválido." });
      }
      const updated = await pool.query(
        "UPDATE bookings SET status = 'authorized', payment_status = 'paid', payment_confirmed_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id",
        [bookingId]
      );
      if (updated.rows.length === 0) {
        return res.status(404).json({ error: "Reserva não encontrada." });
      }
      const email_notification = await sendPurchaseConfirmationEmails(bookingId, "confirmed").catch((mailErr) => {
        console.error("Erro ao enviar e-mail de confirmação da compra:", mailErr);
        return null;
      });
      res.json({ success: true, email_notification });
    } catch (error) {
      console.error("Erro ao autorizar reserva:", error);
      res.status(500).json({ error: "Erro ao autorizar reserva" });
    }
  });

  app.post("/api/admin/reject/:id", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      await pool.query(
        "UPDATE bookings SET status = 'canceled', payment_status = 'rejected' WHERE id = $1",
        [id]
      );
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao recusar reserva:", error);
      res.status(500).json({ error: "Erro ao recusar reserva" });
    }
  });

  app.get("/api/guides/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const guideRes = await pool.query(
        `SELECT id, name, email, role, pix_key, is_verified, verification_status, avatar,
                bio, city, phone, cadastur, languages, specialties
         FROM users WHERE id = $1 AND role = 'guide'`,
        [id]
      );
      if (guideRes.rows.length === 0) {
        return res.status(404).json({ error: "Guide not found" });
      }
      const guide = guideRes.rows[0];
      const toursRes = await pool.query(
        `SELECT 
          tours.*,
          COALESCE(ROUND(AVG(reviews.rating)::numeric, 1), 0)::float as rating,
          COUNT(reviews.id)::int as review_count
        FROM tours 
        LEFT JOIN reviews ON tours.id = reviews.tour_id
        WHERE tours.guide_id = $1
        GROUP BY tours.id
        ORDER BY tours.id DESC`,
        [id]
      );
      const tours = toursRes.rows.map((t) => ({
        ...t,
        price: parseFloat(t.price),
        rating: parseFloat(t.rating) || 0,
        review_count: parseInt(t.review_count, 10) || 0,
      }));
      res.json({ ...guide, tours });
    } catch (error) {
      console.error("Erro ao carregar dados do guia:", error);
      res.status(500).json({ error: "Erro interno no servidor" });
    }
  });

  app.get("/api/guides/:id/reviews", async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `SELECT 
          reviews.*, 
          tours.title as tour_title,
          tours.location as tour_location,
          COALESCE(users.name, reviews.traveler_name, 'Visitante') as traveler_name,
          COALESCE(users.avatar, reviews.traveler_avatar, '') as traveler_avatar
        FROM reviews
        JOIN tours ON reviews.tour_id = tours.id
        LEFT JOIN users ON reviews.traveler_id = users.id
        WHERE tours.guide_id = $1
        ORDER BY reviews.created_at DESC`,
        [id]
      );
      res.json(result.rows);
    } catch (error) {
      console.error("Erro ao listar avaliações do guia:", error);
      res.status(500).json({ error: "Erro ao buscar avaliações do guia" });
    }
  });

  app.get("/api/tours/:id/reviews", async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `SELECT 
          reviews.*, 
          COALESCE(users.name, reviews.traveler_name, 'Visitante') as traveler_name,
          COALESCE(users.avatar, reviews.traveler_avatar, '') as traveler_avatar
        FROM reviews
        LEFT JOIN users ON reviews.traveler_id = users.id
        WHERE reviews.tour_id = $1
        ORDER BY reviews.created_at DESC`,
        [id]
      );
      res.json(result.rows);
    } catch (error: any) {
      console.error("Erro ao listar avaliações:", error);
      res.status(500).json({ error: "Erro ao buscar avaliações" });
    }
  });

  app.post("/api/reviews", async (req, res) => {
    const { tour_id, traveler_id, rating, comment, traveler_name, traveler_avatar } = req.body;
    if (!tour_id || !rating) {
      return res.status(400).json({ error: "Passeio e nota são obrigatórios." });
    }

    try {
      const tourCheck = await pool.query("SELECT id FROM tours WHERE id = $1", [Number(tour_id)]);
      if (tourCheck.rows.length === 0) {
        return res.status(404).json({ error: "Passeio não encontrado." });
      }

      let name = traveler_name;
      let avatar = traveler_avatar || "";
      let validTravelerId: number | null = null;

      if (traveler_id) {
        const userRes = await pool.query("SELECT id, name, avatar FROM users WHERE id = $1", [Number(traveler_id)]);
        if (userRes.rows.length > 0) {
          const user = userRes.rows[0];
          validTravelerId = user.id;
          if (!name) name = user.name;
          if (!avatar) avatar = user.avatar;
        }
      }

      if (!name || name.trim() === "") {
        name = "Visitante";
      }

      const result = await pool.query(
        `INSERT INTO reviews (tour_id, traveler_id, rating, comment, traveler_name, traveler_avatar)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [Number(tour_id), validTravelerId, Number(rating), comment || "", name.trim(), avatar]
      );

      const statsRes = await pool.query(
        `SELECT 
          COALESCE(ROUND(AVG(rating)::numeric, 1), 0)::float as avg_rating,
          COUNT(id)::int as total_reviews
         FROM reviews WHERE tour_id = $1`,
        [tour_id]
      );

      const stats = statsRes.rows[0];

      res.status(201).json({
        id: result.rows[0].id,
        rating: stats ? stats.avg_rating : rating,
        review_count: stats ? stats.total_reviews : 1,
        message: "Avaliação publicada com sucesso!",
      });
    } catch (error: any) {
      console.error("Erro ao publicar avaliação:", error);
      res.status(500).json({ error: "Erro interno no servidor ao publicar avaliação" });
    }
  });

  app.post("/api/guide-application", async (req, res) => {
    try {
      const {
        name,
        email,
        phone,
        city,
        pix_key,
        languages,
        specialties,
        experience,
        create_account,
        password,
      } = req.body || {};

      const cleanName = typeof name === "string" ? name.trim() : "";
      const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
      const cleanPhone = typeof phone === "string" ? phone.trim() : "";
      const cleanCity = typeof city === "string" ? city.trim() : "";
      const cleanPixKey = typeof pix_key === "string" ? pix_key.trim() : "";
      const cleanLanguages = typeof languages === "string" ? languages.trim() : "";
      const cleanSpecialties = typeof specialties === "string" ? specialties.trim() : "";
      const cleanExperience = typeof experience === "string" ? experience.trim() : "";
      const wantsAccount = Boolean(create_account) && typeof password === "string" && password.length > 0;

      if (!cleanName || !cleanEmail || !isValidEmail(cleanEmail) || !cleanCity || !cleanExperience) {
        return res.status(400).json({
          error: "Nome completo, e-mail válido, cidade de atuação e resumo da experiência são obrigatórios.",
        });
      }

      if (wantsAccount && password.length < 6) {
        return res.status(400).json({ error: "A senha da conta de guia deve ter pelo menos 6 caracteres." });
      }

      let createdUser: Record<string, any> | null = null;
      let authToken: string | undefined;

      if (wantsAccount) {
        const existingUser = await pool.query(
          `SELECT ${SAFE_USER_RETURNING}, password FROM users WHERE LOWER(email) = $1 LIMIT 1`,
          [cleanEmail]
        );
        if (existingUser.rows.length > 0) {
          const rawExisting = existingUser.rows[0];
          if (rawExisting.role === "admin") {
            return res.status(403).json({ error: "Esta conta administrativa não pode ser convertida por aqui." });
          }
          if (!verifyUserPassword(password, rawExisting.password)) {
            return res.status(401).json({
              error: "Este e-mail já possui conta. Informe sua senha atual correta para ativar o perfil de Guia ou faça login.",
            });
          }
          const upgradedRes = await pool.query(
            `UPDATE users
             SET role = 'guide',
                 is_verified = CASE WHEN is_verified = 1 OR verification_status = 'verified' THEN 1 ELSE 0 END,
                 verification_status = CASE WHEN is_verified = 1 OR verification_status = 'verified' THEN 'verified' ELSE 'pending' END,
                 name = $1,
                 city = $2,
                 phone = COALESCE(NULLIF($3, ''), phone),
                 pix_key = COALESCE(NULLIF($4, ''), pix_key),
                 languages = COALESCE(NULLIF($5, ''), languages, 'Português'),
                 specialties = COALESCE(NULLIF($6, ''), specialties),
                 bio = $7
             WHERE id = $8
             RETURNING ${SAFE_USER_RETURNING}`,
            [
              cleanName,
              cleanCity,
              cleanPhone,
              cleanPixKey,
              cleanLanguages,
              cleanSpecialties,
              cleanExperience,
              rawExisting.id,
            ]
          );
          createdUser = upgradedRes.rows[0] || null;
          if (createdUser) {
            authToken = signAuthToken(createdUser as { id: number; email: string; role: string });
            setSessionCookie(req, res, authToken);
          }
        } else {
          const hashedPassword = hashPasscodeScrypt(password);
          const insertedUser = await pool.query(
            `INSERT INTO users (name, email, password, role, city, phone, pix_key, languages, specialties, bio, verification_status, is_verified)
             VALUES ($1, $2, $3, 'guide', $4, $5, $6, $7, $8, $9, 'pending', 0)
             RETURNING ${SAFE_USER_RETURNING}`,
            [
              cleanName,
              cleanEmail,
              hashedPassword,
              cleanCity,
              cleanPhone || null,
              cleanPixKey || null,
              cleanLanguages || "Português",
              cleanSpecialties || null,
              cleanExperience,
            ]
          );
          createdUser = insertedUser.rows[0] || null;
          if (createdUser) {
            authToken = signAuthToken(createdUser as { id: number; email: string; role: string });
            setSessionCookie(req, res, authToken);
          }
        }
      }

      const insertedApp = await pool.query(
        `INSERT INTO guide_applications (name, email, phone, city, pix_key, languages, specialties, experience, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending')
         RETURNING *`,
        [
          cleanName,
          cleanEmail,
          cleanPhone,
          cleanCity,
          cleanPixKey,
          cleanLanguages,
          cleanSpecialties,
          cleanExperience,
        ]
      );
      const application = insertedApp.rows[0];
      const email_notification = await sendGuideApplicationEmail(application, "submitted", {
        userId: createdUser ? Number(createdUser.id) : null,
        appBaseUrl: resolveEmailBaseUrl(req),
      });

      res.status(201).json({
        success: true,
        application,
        email_notification,
        ...(createdUser ? { user: createdUser, auth_token: authToken } : {}),
      });
    } catch (error: any) {
      console.error("Erro ao registrar candidatura de guia:", error);
      res.status(500).json({ error: "Erro interno ao registrar cadastro de guia parceiro." });
    }
  });

  app.post("/api/guide-application/:id/confirm", async (req, res) => {
    try {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({ error: "Identificador de candidatura inválido." });
      }
      const existingRes = await pool.query("SELECT * FROM guide_applications WHERE id = $1 LIMIT 1", [appId]);
      if (existingRes.rows.length === 0) {
        return res.status(404).json({ error: "Cadastro de guia parceiro não encontrado." });
      }
      const current = existingRes.rows[0];
      const body = req.body || {};
      const bodyEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!bodyEmail || bodyEmail !== String(current.email || "").trim().toLowerCase()) {
        return res.status(403).json({ error: "O e-mail informado não confere com este cadastro." });
      }

      const nextName = typeof body.name === "string" && body.name.trim() ? body.name.trim() : current.name;
      const nextPhone = body.phone !== undefined ? String(body.phone || "").trim() : String(current.phone || "");
      const nextCity = typeof body.city === "string" && body.city.trim() ? body.city.trim() : current.city;
      const nextPixKey = body.pix_key !== undefined ? String(body.pix_key || "").trim() : String(current.pix_key || "");
      const nextLanguages = body.languages !== undefined ? String(body.languages || "").trim() : String(current.languages || "");
      const nextSpecialties = body.specialties !== undefined ? String(body.specialties || "").trim() : String(current.specialties || "");
      const nextExperience = typeof body.experience === "string" && body.experience.trim() ? body.experience.trim() : current.experience;

      const updatedRes = await pool.query(
        `UPDATE guide_applications
         SET name = $1,
             phone = $2,
             city = $3,
             pix_key = $4,
             languages = $5,
             specialties = $6,
             experience = $7,
             status = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END,
             confirmed_at = CURRENT_TIMESTAMP
         WHERE id = $8
         RETURNING *`,
        [
          nextName,
          nextPhone,
          nextCity,
          nextPixKey,
          nextLanguages,
          nextSpecialties,
          nextExperience,
          appId,
        ]
      );
      const updatedApp = updatedRes.rows[0];

      // Sync optional guide profile fields only if caller presents a valid token for the same user
      const authHeader = req.headers.authorization || "";
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const verified = token ? verifyAuthToken(token) : null;
      if (verified && verified.role === "guide" && verified.email.toLowerCase() === bodyEmail) {
        await pool
          .query(
            `UPDATE users
             SET name = $1, phone = $2, city = $3, pix_key = $4, languages = $5, specialties = $6, bio = $7
             WHERE id = $8 AND role = 'guide'`,
            [
              nextName,
              nextPhone || null,
              nextCity,
              nextPixKey || null,
              nextLanguages || null,
              nextSpecialties || null,
              nextExperience,
              verified.id,
            ]
          )
          .catch(() => undefined);
      }

      const email_notification = await sendGuideApplicationEmail(updatedApp, "confirmed", {
        userId: verified?.id ?? null,
        appBaseUrl: resolveEmailBaseUrl(req),
      });
      res.json({ success: true, application: updatedApp, email_notification });
    } catch (error) {
      console.error("Erro ao confirmar candidatura de guia:", error);
      res.status(500).json({ error: "Erro interno ao confirmar dados do guia parceiro." });
    }
  });

  app.get("/api/guide-approval/details", async (req, res) => {
    try {
      const token = typeof req.query.token === "string" ? req.query.token : "";
      const verified = verifyGuideApprovalToken(token);
      if (!verified) {
        return res.status(401).json({ error: "Link de aprovação inválido ou expirado." });
      }

      let application: Record<string, any> | null = null;
      if (verified.applicationId) {
        const appRes = await pool.query("SELECT * FROM guide_applications WHERE id = $1 LIMIT 1", [
          verified.applicationId,
        ]);
        application = appRes.rows[0] || null;
      }
      if (!application) {
        const appByEmail = await pool.query(
          "SELECT * FROM guide_applications WHERE LOWER(email) = $1 ORDER BY id DESC LIMIT 1",
          [verified.email]
        );
        application = appByEmail.rows[0] || null;
      }

      let userRow: Record<string, any> | null = null;
      if (verified.userId) {
        const uRes = await pool.query(`SELECT ${SAFE_USER_RETURNING} FROM users WHERE id = $1 LIMIT 1`, [
          verified.userId,
        ]);
        userRow = uRes.rows[0] || null;
      }
      if (!userRow) {
        const uByEmail = await pool.query(`SELECT ${SAFE_USER_RETURNING} FROM users WHERE LOWER(email) = $1 LIMIT 1`, [
          verified.email,
        ]);
        userRow = uByEmail.rows[0] || null;
      }

      if (!application && !userRow) {
        return res.status(404).json({ error: "Cadastro de guia não encontrado na plataforma." });
      }

      const alreadyApproved = Boolean(
        (userRow && (Number(userRow.is_verified) === 1 || userRow.verification_status === "verified")) ||
          (!userRow && application?.status === "approved")
      );
      const currentStatus = alreadyApproved
        ? "approved"
        : application?.status === "rejected" || userRow?.verification_status === "rejected"
          ? "rejected"
          : application?.status || userRow?.verification_status || "pending";

      res.json({
        application,
        user: userRow,
        already_approved: alreadyApproved,
        current_status: currentStatus,
      });
    } catch (error) {
      console.error("Erro ao consultar dados para aprovação de guia:", error);
      res.status(500).json({ error: "Erro ao carregar dados do cadastro de guia." });
    }
  });

  app.post("/api/guide-approval/decision", async (req, res) => {
    try {
      if (!hasValidSameOriginOrCsrfHeader(req)) {
        return res.status(403).json({ error: "Solicitação de aprovação bloqueada por validação de origem." });
      }
      const { token, decision } = req.body || {};
      const verified = verifyGuideApprovalToken(token);
      if (!verified) {
        return res.status(401).json({ error: "Link de aprovação inválido ou expirado." });
      }
      if (decision !== "approve" && decision !== "reject") {
        return res.status(400).json({ error: "Informe uma decisão válida ('approve' ou 'reject')." });
      }

      let application: Record<string, any> | null = null;
      if (verified.applicationId) {
        const appRes = await pool.query("SELECT * FROM guide_applications WHERE id = $1 LIMIT 1", [
          verified.applicationId,
        ]);
        application = appRes.rows[0] || null;
      }
      if (!application) {
        const appByEmail = await pool.query(
          "SELECT * FROM guide_applications WHERE LOWER(email) = $1 ORDER BY id DESC LIMIT 1",
          [verified.email]
        );
        application = appByEmail.rows[0] || null;
      }

      let targetUser: Record<string, any> | null = null;
      if (verified.userId) {
        const uRes = await pool.query(`SELECT ${SAFE_USER_RETURNING} FROM users WHERE id = $1 LIMIT 1`, [
          verified.userId,
        ]);
        targetUser = uRes.rows[0] || null;
      }
      if (!targetUser) {
        const uByEmail = await pool.query(`SELECT ${SAFE_USER_RETURNING} FROM users WHERE LOWER(email) = $1 LIMIT 1`, [
          verified.email,
        ]);
        targetUser = uByEmail.rows[0] || null;
      }

      if (!application && !targetUser) {
        return res.status(404).json({ error: "Cadastro de guia não encontrado." });
      }

      const nextStatus = decision === "approve" ? "approved" : "rejected";
      if (application) {
        const appUpd = await pool.query(
          `UPDATE guide_applications
           SET status = $1,
               confirmed_at = COALESCE(confirmed_at, CURRENT_TIMESTAMP)
           WHERE id = $2
           RETURNING *`,
          [nextStatus, application.id]
        );
        application = appUpd.rows[0] || application;
      }

      let updatedUser: Record<string, any> | null = targetUser;
      if (targetUser && targetUser.role !== "admin") {
        if (decision === "approve") {
          const usrUpd = await pool.query(
            `UPDATE users
             SET role = CASE WHEN role = 'traveler' THEN 'guide' ELSE role END,
                 is_verified = 1,
                 verification_status = 'verified',
                 city = COALESCE(NULLIF(city, ''), $1),
                 phone = COALESCE(NULLIF(phone, ''), $2),
                 pix_key = COALESCE(NULLIF(pix_key, ''), $3),
                 languages = COALESCE(NULLIF(languages, ''), $4),
                 specialties = COALESCE(NULLIF(specialties, ''), $5),
                 bio = COALESCE(NULLIF(bio, ''), $6)
             WHERE id = $7 AND role != 'admin'
             RETURNING ${SAFE_USER_RETURNING}`,
            [
              application?.city || null,
              application?.phone || null,
              application?.pix_key || null,
              application?.languages || null,
              application?.specialties || null,
              application?.experience || null,
              targetUser.id,
            ]
          );
          updatedUser = usrUpd.rows[0] || updatedUser;
        } else {
          const usrUpd = await pool.query(
            `UPDATE users
             SET is_verified = 0,
                 verification_status = 'rejected'
             WHERE id = $1 AND role != 'admin'
             RETURNING ${SAFE_USER_RETURNING}`,
            [targetUser.id]
          );
          updatedUser = usrUpd.rows[0] || updatedUser;
        }
      }

      const notificationPayload = application || {
        id: updatedUser?.id || 0,
        name: updatedUser?.name || "Guia",
        email: updatedUser?.email || verified.email,
        phone: updatedUser?.phone || "",
        city: updatedUser?.city || "",
        pix_key: updatedUser?.pix_key || "",
        languages: updatedUser?.languages || "",
        specialties: updatedUser?.specialties || "",
        experience: updatedUser?.bio || "",
      };

      const email_notification = await sendGuideApplicationEmail(
        notificationPayload,
        decision === "approve" ? "approved" : "rejected",
        {
          userId: updatedUser ? Number(updatedUser.id) : null,
          appBaseUrl: resolveEmailBaseUrl(req),
          skipOwnerEmail: true,
        }
      ).catch(() => null);

      res.json({
        success: true,
        decision,
        current_status: nextStatus,
        already_approved: decision === "approve",
        application,
        user: updatedUser,
        email_notification,
      });
    } catch (error) {
      console.error("Erro ao processar decisão de aprovação de guia:", error);
      res.status(500).json({ error: "Erro interno ao registrar decisão de aprovação do guia." });
    }
  });

  app.get("/api/admin/guide-applications", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query("SELECT * FROM guide_applications ORDER BY created_at DESC");
      res.json(result.rows);
    } catch (error) {
      console.error("Erro ao listar candidaturas de guia:", error);
      res.status(500).json({ error: "Erro ao buscar candidaturas" });
    }
  });

  app.post("/api/admin/guide-applications", requireAdmin, async (req, res) => {
    try {
      const { name, email, phone, city, pix_key, languages, specialties, experience, status } = req.body || {};
      const cleanName = typeof name === "string" ? name.trim() : "";
      const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
      const cleanPhone = typeof phone === "string" ? phone.trim() : "";
      const cleanCity = typeof city === "string" ? city.trim() : "";
      const cleanPixKey = typeof pix_key === "string" ? pix_key.trim() : "";
      const cleanLanguages = typeof languages === "string" ? languages.trim() : "";
      const cleanSpecialties = typeof specialties === "string" ? specialties.trim() : "";
      const cleanExp = typeof experience === "string" ? experience.trim() : "";
      if (!cleanName || !cleanEmail || !isValidEmail(cleanEmail) || !cleanCity) {
        return res.status(400).json({ error: "Nome, e-mail válido e cidade são obrigatórios." });
      }
      const allowedAppStatuses = new Set(["pending", "confirmed", "approved", "rejected"]);
      const safeStatus = allowedAppStatuses.has(String(status)) ? String(status) : "pending";
      const inserted = await pool.query(
        `INSERT INTO guide_applications (name, email, phone, city, pix_key, languages, specialties, experience, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          cleanName,
          cleanEmail,
          cleanPhone,
          cleanCity,
          cleanPixKey,
          cleanLanguages,
          cleanSpecialties,
          cleanExp || "Cadastrado pela administração",
          safeStatus,
        ]
      );
      res.status(201).json({ success: true, application: inserted.rows[0] });
    } catch (error) {
      console.error("Erro ao cadastrar candidatura de guia:", error);
      res.status(500).json({ error: "Erro ao cadastrar candidatura" });
    }
  });

  app.put("/api/admin/guide-applications/:id", requireAdmin, async (req, res) => {
    try {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({ error: "Identificador de candidatura inválido." });
      }
      const existing = await pool.query("SELECT * FROM guide_applications WHERE id = $1", [appId]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Candidatura não encontrada" });
      }
      const cur = existing.rows[0];
      const { name, email, phone, city, pix_key, languages, specialties, experience, status } = req.body || {};
      const nextName = name !== undefined ? String(name).trim() : cur.name;
      const nextEmail = email !== undefined ? String(email).trim().toLowerCase() : cur.email;
      const nextPhone = phone !== undefined ? String(phone).trim() : String(cur.phone || "");
      const nextCity = city !== undefined ? String(city).trim() : cur.city;
      const nextPixKey = pix_key !== undefined ? String(pix_key).trim() : String(cur.pix_key || "");
      const nextLanguages = languages !== undefined ? String(languages).trim() : String(cur.languages || "");
      const nextSpecialties = specialties !== undefined ? String(specialties).trim() : String(cur.specialties || "");
      const nextExp = experience !== undefined ? String(experience).trim() : cur.experience;
      const allowedAppStatuses = new Set(["pending", "confirmed", "approved", "rejected"]);
      const nextStatus = status !== undefined && allowedAppStatuses.has(String(status)) ? String(status) : cur.status;
      if (!nextName || !isValidEmail(nextEmail) || !nextCity) {
        return res.status(400).json({ error: "Nome, e-mail válido e cidade são obrigatórios." });
      }
      const updated = await pool.query(
        `UPDATE guide_applications
         SET name = $1, email = $2, phone = $3, city = $4, pix_key = $5, languages = $6, specialties = $7, experience = $8, status = $9
         WHERE id = $10
         RETURNING *`,
        [
          nextName,
          nextEmail,
          nextPhone,
          nextCity,
          nextPixKey,
          nextLanguages,
          nextSpecialties,
          nextExp,
          nextStatus,
          appId,
        ]
      );
      res.json({ success: true, application: updated.rows[0] });
    } catch (error) {
      console.error("Erro ao atualizar candidatura:", error);
      res.status(500).json({ error: "Erro ao atualizar candidatura" });
    }
  });

  app.delete("/api/admin/guide-applications/:id", requireAdmin, async (req, res) => {
    try {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({ error: "Identificador inválido." });
      }
      const deleted = await pool.query("DELETE FROM guide_applications WHERE id = $1 RETURNING id", [appId]);
      if (deleted.rows.length === 0) {
        return res.status(404).json({ error: "Candidatura não encontrada" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao excluir candidatura:", error);
      res.status(500).json({ error: "Erro ao excluir candidatura" });
    }
  });

  app.post("/api/admin/guide-applications/:id/approve", requireAdmin, async (req, res) => {
    try {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({ error: "Identificador inválido." });
      }
      const result = await pool.query(
        "UPDATE guide_applications SET status = 'approved' WHERE id = $1 RETURNING *",
        [appId]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Candidatura não encontrada" });
      }
      const application = result.rows[0];
      const cleanEmail = String(application.email || "").trim().toLowerCase();
      if (isValidEmail(cleanEmail)) {
        await pool
          .query(
            `UPDATE users
             SET role = CASE WHEN role = 'traveler' THEN 'guide' ELSE role END,
                 city = COALESCE(NULLIF(city, ''), $1),
                 phone = COALESCE(NULLIF(phone, ''), $2),
                 pix_key = COALESCE(NULLIF(pix_key, ''), $3),
                 languages = COALESCE(NULLIF(languages, ''), $4),
                 specialties = COALESCE(NULLIF(specialties, ''), $5),
                 is_verified = CASE WHEN role IN ('guide', 'traveler') THEN 1 ELSE is_verified END,
                 verification_status = CASE WHEN role IN ('guide', 'traveler') THEN 'verified' ELSE verification_status END
             WHERE LOWER(email) = $6 AND role != 'admin'`,
            [
              application.city || null,
              application.phone || null,
              application.pix_key || null,
              application.languages || null,
              application.specialties || null,
              cleanEmail,
            ]
          )
          .catch(() => undefined);
      }
      const email_notification = await sendGuideApplicationEmail(application, "approved", {
        appBaseUrl: resolveEmailBaseUrl(req),
      });
      res.json({ success: true, application, email_notification });
    } catch (error) {
      console.error("Erro ao aprovar candidatura de guia:", error);
      res.status(500).json({ error: "Erro ao aprovar candidatura" });
    }
  });

  app.post("/api/admin/guide-applications/:id/reject", requireAdmin, async (req, res) => {
    try {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({ error: "Identificador inválido." });
      }
      const result = await pool.query(
        "UPDATE guide_applications SET status = 'rejected' WHERE id = $1 RETURNING *",
        [appId]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Candidatura não encontrada" });
      }
      const application = result.rows[0];
      const cleanEmail = String(application.email || "").trim().toLowerCase();
      if (isValidEmail(cleanEmail)) {
        await pool
          .query(
            `UPDATE users
             SET is_verified = 0,
                 verification_status = 'rejected'
             WHERE LOWER(email) = $1 AND role != 'admin'`,
            [cleanEmail]
          )
          .catch(() => undefined);
      }
      res.json({ success: true, application });
    } catch (error) {
      console.error("Erro ao recusar candidatura de guia:", error);
      res.status(500).json({ error: "Erro ao recusar candidatura" });
    }
  });

  app.get("/api/admin/guides", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT 
          users.id, users.name, users.email, users.role, users.pix_key, users.is_verified,
          users.verification_status, users.verification_docs, users.provider, users.avatar,
          users.bio, users.city, users.phone, users.cadastur, users.languages, users.specialties,
          users.created_at,
          COUNT(DISTINCT tours.id)::int as tours_count,
          COUNT(DISTINCT reviews.id)::int as reviews_count
        FROM users
        LEFT JOIN tours ON tours.guide_id = users.id
        LEFT JOIN reviews ON reviews.tour_id = tours.id
        WHERE users.role = 'guide'
        GROUP BY users.id
        ORDER BY users.id DESC
      `);
      res.json(result.rows);
    } catch (error) {
      console.error("Erro ao listar guias no admin:", error);
      res.status(500).json({ error: "Erro ao buscar guias" });
    }
  });

  app.post("/api/admin/guides", requireAdmin, async (req, res) => {
    try {
      const {
        name, email, password, pix_key, avatar, bio, city, phone,
        cadastur, languages, specialties, is_verified
      } = req.body || {};

      const cleanName = typeof name === "string" ? name.trim() : "";
      const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
      const cleanPass = typeof password === "string" ? password : "";
      if (!cleanName || !cleanEmail || !isValidEmail(cleanEmail)) {
        return res.status(400).json({ error: "Informe nome e e-mail válido para o guia." });
      }
      if (cleanPass.length < 4 || cleanPass.length > 128) {
        return res.status(400).json({ error: "A senha inicial do guia deve ter entre 4 e 128 caracteres." });
      }
      const passHash = hashPasscodeScrypt(cleanPass);
      const verifiedInt = is_verified ? 1 : 0;
      const verStatus = verifiedInt === 1 ? "verified" : "none";

      const ins = await pool.query(
        `INSERT INTO users (
           name, email, password, role, pix_key, avatar, bio, city, phone,
           cadastur, languages, specialties, is_verified, verification_status
         )
         VALUES ($1, $2, $3, 'guide', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING ${SAFE_USER_RETURNING}`,
        [
          cleanName, cleanEmail, passHash, pix_key || "", avatar || "", bio || "",
          city || "", phone || "", cadastur || "", languages || "", specialties || "",
          verifiedInt, verStatus
        ]
      );
      res.status(201).json({ ...ins.rows[0], tours_count: 0, reviews_count: 0 });
    } catch (error: any) {
      if (error.code === "23505") {
        return res.status(400).json({ error: "Este e-mail já está cadastrado na plataforma." });
      }
      console.error("Erro ao cadastrar guia no admin:", error);
      res.status(500).json({ error: "Erro ao cadastrar guia" });
    }
  });

  app.put("/api/admin/guides/:id", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const {
        name, pix_key, avatar, bio, city, phone, cadastur, languages, specialties,
        is_verified, verification_status
      } = req.body;

      const existing = await pool.query("SELECT * FROM users WHERE id = $1 AND role = 'guide'", [id]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Guia não encontrado" });
      }
      const current = existing.rows[0];

      const nextVerified = is_verified !== undefined ? Number(is_verified) : current.is_verified;
      const nextStatus = verification_status !== undefined
        ? verification_status
        : (is_verified !== undefined ? (Number(is_verified) === 1 ? "verified" : "none") : current.verification_status);

      const updated = await pool.query(
        `UPDATE users 
         SET name = $1, pix_key = $2, avatar = $3, bio = $4, city = $5, phone = $6,
             cadastur = $7, languages = $8, specialties = $9, is_verified = $10, verification_status = $11
         WHERE id = $12
         RETURNING id, name, email, role, pix_key, is_verified, verification_status, verification_docs,
                   provider, avatar, bio, city, phone, cadastur, languages, specialties, created_at`,
        [
          name !== undefined ? name : current.name,
          pix_key !== undefined ? pix_key : current.pix_key,
          avatar !== undefined ? avatar : current.avatar,
          bio !== undefined ? bio : current.bio,
          city !== undefined ? city : current.city,
          phone !== undefined ? phone : current.phone,
          cadastur !== undefined ? cadastur : current.cadastur,
          languages !== undefined ? languages : current.languages,
          specialties !== undefined ? specialties : current.specialties,
          nextVerified,
          nextStatus,
          id,
        ]
      );
      res.json(updated.rows[0]);
    } catch (error) {
      console.error("Erro ao atualizar guia no admin:", error);
      res.status(500).json({ error: "Erro ao atualizar dados do guia" });
    }
  });

  app.delete("/api/admin/guides/:id", requireAdmin, async (req, res) => {
    try {
      const guideId = Number(req.params.id);
      if (!Number.isInteger(guideId) || guideId <= 0) {
        return res.status(400).json({ error: "Identificador de guia inválido." });
      }
      const deleted = await pool.query("DELETE FROM users WHERE id = $1 AND role = 'guide' RETURNING id", [guideId]);
      if (deleted.rows.length === 0) {
        return res.status(404).json({ error: "Guia não encontrado." });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao excluir guia no admin:", error);
      res.status(500).json({ error: "Erro ao excluir guia" });
    }
  });

  app.get("/api/admin/reviews", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT 
          reviews.*,
          tours.title as tour_title,
          tours.location as tour_location,
          guide.name as guide_name,
          COALESCE(users.name, reviews.traveler_name, 'Visitante') as traveler_name,
          COALESCE(users.avatar, reviews.traveler_avatar, '') as traveler_avatar
        FROM reviews
        JOIN tours ON reviews.tour_id = tours.id
        JOIN users as guide ON tours.guide_id = guide.id
        LEFT JOIN users ON reviews.traveler_id = users.id
        ORDER BY reviews.created_at DESC
      `);
      res.json(result.rows);
    } catch (error) {
      console.error("Erro ao listar avaliações no admin:", error);
      res.status(500).json({ error: "Erro ao buscar avaliações" });
    }
  });

  app.post("/api/admin/reviews", requireAdmin, async (req, res) => {
    try {
      const { tour_id, traveler_id, rating, comment, traveler_name, traveler_avatar } = req.body || {};
      const tid = Number(tour_id);
      const numRating = Number(rating);
      if (!Number.isInteger(tid) || tid <= 0 || !Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
        return res.status(400).json({ error: "Informe passeio válido e nota entre 1 e 5." });
      }
      const tourCheck = await pool.query("SELECT id FROM tours WHERE id = $1", [tid]);
      if (tourCheck.rows.length === 0) return res.status(404).json({ error: "Passeio não encontrado." });

      let validTravelerId: number | null = null;
      let resolvedName = typeof traveler_name === "string" && traveler_name.trim() ? traveler_name.trim() : "Visitante";
      let resolvedAvatar = typeof traveler_avatar === "string" ? traveler_avatar.trim() : "";

      if (traveler_id) {
        const uRes = await pool.query("SELECT id, name, avatar FROM users WHERE id = $1", [Number(traveler_id)]);
        if (uRes.rows.length > 0) {
          validTravelerId = uRes.rows[0].id;
          if (!traveler_name) resolvedName = uRes.rows[0].name;
          if (!resolvedAvatar) resolvedAvatar = uRes.rows[0].avatar || "";
        }
      }

      const ins = await pool.query(
        `INSERT INTO reviews (tour_id, traveler_id, rating, comment, traveler_name, traveler_avatar)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [tid, validTravelerId, numRating, typeof comment === "string" ? comment.trim() : "", resolvedName, resolvedAvatar]
      );
      const joined = await pool.query(
        `SELECT reviews.*, tours.title as tour_title, tours.location as tour_location,
                guide.name as guide_name,
                COALESCE(users.name, reviews.traveler_name, 'Visitante') as traveler_name,
                COALESCE(users.avatar, reviews.traveler_avatar, '') as traveler_avatar
         FROM reviews
         JOIN tours ON reviews.tour_id = tours.id
         JOIN users as guide ON tours.guide_id = guide.id
         LEFT JOIN users ON reviews.traveler_id = users.id
         WHERE reviews.id = $1`,
        [ins.rows[0].id]
      );
      res.status(201).json({ success: true, review: joined.rows[0] });
    } catch (error) {
      console.error("Erro ao cadastrar avaliação no admin:", error);
      res.status(500).json({ error: "Erro ao cadastrar avaliação" });
    }
  });

  app.put("/api/admin/reviews/:id", requireAdmin, async (req, res) => {
    try {
      const revId = Number(req.params.id);
      if (!Number.isInteger(revId) || revId <= 0) {
        return res.status(400).json({ error: "Identificador de avaliação inválido." });
      }
      const existing = await pool.query("SELECT * FROM reviews WHERE id = $1", [revId]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Avaliação não encontrada" });
      }
      const cur = existing.rows[0];
      const { tour_id, rating, comment, traveler_name } = req.body || {};
      const nextTourId = tour_id !== undefined ? Number(tour_id) : cur.tour_id;
      const nextRating = rating !== undefined ? Number(rating) : cur.rating;
      if (!Number.isInteger(nextRating) || nextRating < 1 || nextRating > 5) {
        return res.status(400).json({ error: "Nota deve ser entre 1 e 5." });
      }
      const nextComment = comment !== undefined ? String(comment).trim() : (cur.comment || "");
      const nextName = traveler_name !== undefined && String(traveler_name).trim()
        ? String(traveler_name).trim()
        : cur.traveler_name;

      await pool.query(
        `UPDATE reviews SET tour_id = $1, rating = $2, comment = $3, traveler_name = $4 WHERE id = $5`,
        [nextTourId, nextRating, nextComment, nextName, revId]
      );
      const joined = await pool.query(
        `SELECT reviews.*, tours.title as tour_title, tours.location as tour_location,
                guide.name as guide_name,
                COALESCE(users.name, reviews.traveler_name, 'Visitante') as traveler_name,
                COALESCE(users.avatar, reviews.traveler_avatar, '') as traveler_avatar
         FROM reviews
         JOIN tours ON reviews.tour_id = tours.id
         JOIN users as guide ON tours.guide_id = guide.id
         LEFT JOIN users ON reviews.traveler_id = users.id
         WHERE reviews.id = $1`,
        [revId]
      );
      res.json({ success: true, review: joined.rows[0] });
    } catch (error) {
      console.error("Erro ao atualizar avaliação no admin:", error);
      res.status(500).json({ error: "Erro ao atualizar avaliação" });
    }
  });

  app.delete("/api/admin/reviews/:id", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query("DELETE FROM reviews WHERE id = $1 RETURNING id", [id]);
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Avaliação não encontrada" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao excluir avaliação:", error);
      res.status(500).json({ error: "Erro ao excluir avaliação" });
    }
  });

  app.get("/api/admin/email-logs", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT email_logs.*, users.role as user_role
        FROM email_logs
        LEFT JOIN users ON email_logs.user_id = users.id
        ORDER BY email_logs.created_at DESC
        LIMIT 200
      `);
      res.json(result.rows);
    } catch (error) {
      console.error("Erro ao listar logs de e-mail:", error);
      res.status(500).json({ error: "Erro ao buscar histórico de e-mails" });
    }
  });

  app.post("/api/admin/email-logs/:id/resend", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const logRes = await pool.query(
        `SELECT email_logs.*, COALESCE(users.role, 'traveler') as user_role
         FROM email_logs
         LEFT JOIN users ON email_logs.user_id = users.id
         WHERE email_logs.id = $1`,
        [id]
      );
      if (logRes.rows.length === 0) {
        return res.status(404).json({ error: "Registro de e-mail não encontrado" });
      }
      const entry = logRes.rows[0];
      let email_notification;
      if (entry.html_body || entry.text_body) {
        email_notification = await dispatchTrackedEmail({
          userId: entry.user_id,
          recipientEmail: entry.recipient_email,
          recipientName: entry.recipient_name || "Usuário",
          emailType: entry.email_type || "welcome",
          subject: entry.subject || "Notificação travelSguide",
          textBody: entry.text_body || entry.subject || "",
          htmlBody: entry.html_body || `<p>${escapeHtml(String(entry.text_body || entry.subject || ""))}</p>`,
        });
      } else {
        email_notification = await sendWelcomeEmail({
          userId: entry.user_id,
          name: entry.recipient_name || "Usuário",
          email: entry.recipient_email,
          role: entry.user_role,
        });
      }
      res.json({ success: true, email_notification });
    } catch (error) {
      console.error("Erro ao reenviar e-mail:", error);
      res.status(500).json({ error: "Erro ao reenviar e-mail" });
    }
  });

  app.delete("/api/admin/email-logs/:id", requireAdmin, async (req, res) => {
    try {
      const logId = Number(req.params.id);
      if (!Number.isInteger(logId) || logId <= 0) {
        return res.status(400).json({ error: "Identificador de log inválido." });
      }
      const deleted = await pool.query("DELETE FROM email_logs WHERE id = $1 RETURNING id", [logId]);
      if (deleted.rows.length === 0) {
        return res.status(404).json({ error: "Registro de e-mail não encontrado." });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao excluir registro de e-mail:", error);
      res.status(500).json({ error: "Erro ao excluir registro de e-mail" });
    }
  });

  // --- Restricted Admin Access Gate Endpoints ---
  app.get("/api/admin/access-gate/status", async (req, res) => {
    try {
      const state = await getAdminGateState();
      const gateHeader = typeof req.headers["x-admin-gate-token"] === "string" ? req.headers["x-admin-gate-token"].trim() : "";
      const unlocked = verifyGateToken(gateHeader);
      res.json({
        has_passcode: state.has_passcode,
        source: state.source,
        unlocked,
      });
    } catch (error) {
      console.error("Erro ao consultar estado do bloqueio administrativo:", error);
      res.status(500).json({ error: "Erro ao consultar estado do bloqueio administrativo" });
    }
  });

  app.post("/api/admin/access-gate/setup", async (req, res) => {
    try {
      const { passcode, confirm_passcode, admin_name, admin_email, admin_password } = req.body || {};
      const cleanPass = typeof passcode === "string" ? passcode : "";
      const cleanConfirm = typeof confirm_passcode === "string" ? confirm_passcode : cleanPass;

      if (cleanPass.length < 4 || cleanPass.length > 128) {
        return res.status(400).json({ error: "A senha de acesso restrito deve ter entre 4 e 128 caracteres." });
      }
      if (cleanPass !== cleanConfirm) {
        return res.status(400).json({ error: "As senhas informadas não coincidem." });
      }

      const cleanAdminEmail = typeof admin_email === "string" ? admin_email.trim().toLowerCase() : "";
      const cleanAdminPass = typeof admin_password === "string" ? admin_password : "";
      const cleanAdminName = typeof admin_name === "string" && admin_name.trim() ? admin_name.trim() : "Administrador";

      if (cleanAdminEmail || cleanAdminPass) {
        if (!cleanAdminEmail || !isValidEmail(cleanAdminEmail)) {
          return res.status(400).json({ error: "Informe um e-mail válido para a conta do administrador." });
        }
        if (cleanAdminPass.length < 4 || cleanAdminPass.length > 128) {
          return res.status(400).json({ error: "A senha do administrador deve ter entre 4 e 128 caracteres." });
        }
      }

      const state = await getAdminGateState();
      if (state.has_passcode) {
        return res.status(403).json({ error: "A senha de acesso restrito já foi configurada." });
      }

      const hash = hashPasscodeScrypt(cleanPass);
      const inserted = await pool.query(
        `INSERT INTO admin_gate_settings (id, passcode_hash, updated_at)
         VALUES (1, $1, CURRENT_TIMESTAMP)
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [hash]
      );

      if (inserted.rows.length === 0) {
        return res.status(403).json({ error: "A senha de acesso restrito já foi reivindicada por outro administrador." });
      }

      let admin_user: Record<string, any> | null = null;
      let auth_token: string | null = null;

      if (cleanAdminEmail && cleanAdminPass) {
        const adminPassHash = hashPasscodeScrypt(cleanAdminPass);
        const existingAdmin = await pool.query(
          `SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1`,
          [cleanAdminEmail]
        );
        if (existingAdmin.rows.length > 0) {
          const updated = await pool.query(
            `UPDATE users
             SET name = $1, password = $2, role = 'admin', is_verified = 1, verification_status = 'verified'
             WHERE id = $3
             RETURNING ${SAFE_USER_RETURNING}`,
            [cleanAdminName, adminPassHash, existingAdmin.rows[0].id]
          );
          admin_user = updated.rows[0];
        } else {
          const created = await pool.query(
            `INSERT INTO users (name, email, password, role, is_verified, verification_status)
             VALUES ($1, $2, $3, 'admin', 1, 'verified')
             RETURNING ${SAFE_USER_RETURNING}`,
            [cleanAdminName, cleanAdminEmail, adminPassHash]
          );
          admin_user = created.rows[0];
        }
        if (admin_user) {
          auth_token = signAuthToken(admin_user as { id: number; email: string; role: string });
          setSessionCookie(req, res, auth_token);
        }
      }

      const gate_token = signGateToken();
      res.status(201).json({
        unlocked: true,
        source: "database",
        gate_token,
        ...(admin_user && auth_token ? { admin_user, auth_token } : {}),
      });
    } catch (error) {
      console.error("Erro ao configurar senha de acesso restrito:", error);
      res.status(500).json({ error: "Erro interno ao configurar senha de acesso restrito" });
    }
  });

  app.post("/api/admin/claim-account", requireGateToken, async (req, res) => {
    try {
      const { name, email, password, confirm_password } = req.body || {};
      const cleanName = typeof name === "string" && name.trim() ? name.trim() : "Administrador";
      const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
      const cleanPass = typeof password === "string" ? password : "";
      const cleanConfirm = typeof confirm_password === "string" ? confirm_password : cleanPass;

      if (!cleanEmail || !isValidEmail(cleanEmail)) {
        return res.status(400).json({ error: "Informe um e-mail válido para o administrador." });
      }
      if (cleanPass.length < 4 || cleanPass.length > 128) {
        return res.status(400).json({ error: "A nova senha do administrador deve ter entre 4 e 128 caracteres." });
      }
      if (cleanPass !== cleanConfirm) {
        return res.status(400).json({ error: "As senhas informadas não coincidem." });
      }

      const passHash = hashPasscodeScrypt(cleanPass);
      const existing = await pool.query("SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1", [cleanEmail]);
      let adminUser: Record<string, any>;

      if (existing.rows.length > 0) {
        const updated = await pool.query(
          `UPDATE users
           SET name = $1, password = $2, role = 'admin', is_verified = 1, verification_status = 'verified'
           WHERE id = $3
           RETURNING ${SAFE_USER_RETURNING}`,
          [cleanName, passHash, existing.rows[0].id]
        );
        adminUser = updated.rows[0];
      } else {
        const inserted = await pool.query(
          `INSERT INTO users (name, email, password, role, is_verified, verification_status)
           VALUES ($1, $2, $3, 'admin', 1, 'verified')
           RETURNING ${SAFE_USER_RETURNING}`,
          [cleanName, cleanEmail, passHash]
        );
        adminUser = inserted.rows[0];
      }

      const auth_token = signAuthToken(adminUser as { id: number; email: string; role: string });
      setSessionCookie(req, res, auth_token);
      res.json({
        success: true,
        message: "Credenciais de administrador configuradas com sucesso.",
        user: adminUser,
        auth_token,
      });
    } catch (error) {
      console.error("Erro ao configurar conta administrativa:", error);
      res.status(500).json({ error: "Erro interno ao configurar conta administrativa" });
    }
  });

  app.post("/api/admin/access-gate/verify", async (req, res) => {
    try {
      const ip = getClientIp(req);
      if (isGateRateLimited(ip)) {
        return res.status(429).json({ error: "Muitas tentativas incorretas. Aguarde alguns minutos antes de tentar novamente." });
      }

      const { passcode } = req.body || {};
      const cleanPass = typeof passcode === "string" ? passcode : "";
      if (!cleanPass) {
        return res.status(400).json({ error: "Informe a senha de acesso restrito." });
      }

      const state = await getAdminGateState();
      if (!state.has_passcode) {
        return res.status(400).json({ error: "Nenhuma senha de acesso restrito configurada ainda." });
      }

      const isValid =
        state.source === "env"
          ? compareSecretConstantTime(cleanPass, state.envPasscode)
          : verifyPasscodeScrypt(cleanPass, state.dbHash);

      if (!isValid) {
        recordGateFailure(ip);
        return res.status(401).json({ error: "Senha de acesso restrito incorreta." });
      }

      gateAttempts.delete(ip);
      const gate_token = signGateToken();
      res.json({
        unlocked: true,
        source: state.source,
        gate_token,
      });
    } catch (error) {
      console.error("Erro ao validar senha de acesso restrito:", error);
      res.status(500).json({ error: "Erro ao validar senha de acesso restrito" });
    }
  });

  app.put("/api/admin/access-gate/passcode", requireAdmin, async (req, res) => {
    try {
      const { current_passcode, new_passcode } = req.body || {};
      const cleanNew = typeof new_passcode === "string" ? new_passcode : "";
      const cleanCurrent = typeof current_passcode === "string" ? current_passcode : "";

      if (cleanNew.length < 4 || cleanNew.length > 128) {
        return res.status(400).json({ error: "A nova senha deve ter entre 4 e 128 caracteres." });
      }

      const state = await getAdminGateState();
      if (state.source === "env") {
        return res.status(400).json({
          error: "A senha do acesso restrito está definida pela variável ADMIN_ACCESS_PASSCODE no servidor.",
        });
      }

      if (state.source === "database" && !verifyPasscodeScrypt(cleanCurrent, state.dbHash)) {
        return res.status(401).json({ error: "A senha atual do bloqueio está incorreta." });
      }

      const nextHash = hashPasscodeScrypt(cleanNew);
      await pool.query(
        `INSERT INTO admin_gate_settings (id, passcode_hash, updated_at)
         VALUES (1, $1, CURRENT_TIMESTAMP)
         ON CONFLICT (id) DO UPDATE SET passcode_hash = EXCLUDED.passcode_hash, updated_at = CURRENT_TIMESTAMP`,
        [nextHash]
      );

      res.json({ success: true, message: "Senha do acesso restrito atualizada com sucesso." });
    } catch (error) {
      console.error("Erro ao alterar senha do acesso restrito:", error);
      res.status(500).json({ error: "Erro ao atualizar senha do acesso restrito" });
    }
  });

  // --- Admin SMTP Configuration & Recipient Management (Protected) ---
  app.get("/api/admin/smtp-settings", requireAdmin, async (req, res) => {
    try {
      const cfg = await getEffectiveSmtpConfig();
      res.json({
        smtp_host: cfg.host,
        smtp_port: cfg.port,
        smtp_secure: cfg.secure,
        smtp_user: cfg.user,
        smtp_from: cfg.from,
        is_enabled: cfg.is_enabled,
        has_password: Boolean(cfg.pass),
        password_source: cfg.password_source,
        updated_at: cfg.updated_at,
      });
    } catch (error) {
      console.error("Erro ao carregar configurações SMTP:", error);
      res.status(500).json({ error: "Erro ao carregar configurações SMTP" });
    }
  });

  app.put("/api/admin/smtp-settings", requireAdmin, async (req, res) => {
    try {
      const { smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass, smtp_from, is_enabled, clear_password } = req.body || {};

      const cleanHost = typeof smtp_host === "string" ? smtp_host.trim() : "";
      const parsedPort = Number(smtp_port);
      const cleanUser = typeof smtp_user === "string" ? sanitizeHeader(smtp_user) : "";
      const cleanFrom = typeof smtp_from === "string" ? sanitizeHeader(smtp_from) : "";

      if (!cleanHost || !isValidSmtpHost(cleanHost)) {
        return res.status(400).json({ error: "Informe um servidor SMTP válido (ex.: smtp.gmail.com)." });
      }
      if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
        return res.status(400).json({ error: "Informe uma porta SMTP válida entre 1 e 65535." });
      }
      if (!cleanUser) {
        return res.status(400).json({ error: "Informe o usuário/e-mail de autenticação SMTP." });
      }
      if (!cleanFrom) {
        return res.status(400).json({ error: "Informe o remetente padrão (From)." });
      }

      const existingRes = await pool.query("SELECT smtp_pass FROM smtp_settings WHERE id = 1");
      const currentDbPass = existingRes.rows[0]?.smtp_pass || "";

      let nextPass = currentDbPass;
      if (clear_password === true) {
        nextPass = "";
      } else if (typeof smtp_pass === "string" && smtp_pass.trim() !== "") {
        nextPass = smtp_pass;
      }

      const nextSecure =
        parsedPort === 465
          ? 1
          : parsedPort === 587
            ? 0
            : smtp_secure !== undefined
              ? smtp_secure
                ? 1
                : 0
              : 0;
      const nextEnabled = is_enabled !== undefined ? (is_enabled ? 1 : 0) : 1;

      await pool.query(
        `INSERT INTO smtp_settings (id, smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass, smtp_from, is_enabled, updated_at)
         VALUES (1, $1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
         ON CONFLICT (id) DO UPDATE SET
           smtp_host = EXCLUDED.smtp_host,
           smtp_port = EXCLUDED.smtp_port,
           smtp_secure = EXCLUDED.smtp_secure,
           smtp_user = EXCLUDED.smtp_user,
           smtp_pass = EXCLUDED.smtp_pass,
           smtp_from = EXCLUDED.smtp_from,
           is_enabled = EXCLUDED.is_enabled,
           updated_at = CURRENT_TIMESTAMP`,
        [cleanHost, parsedPort, nextSecure, cleanUser, nextPass, cleanFrom, nextEnabled]
      );

      const cfg = await getEffectiveSmtpConfig();
      res.json({
        success: true,
        message: "Configurações SMTP atualizadas com sucesso no sistema!",
        settings: {
          smtp_host: cfg.host,
          smtp_port: cfg.port,
          smtp_secure: cfg.secure,
          smtp_user: cfg.user,
          smtp_from: cfg.from,
          is_enabled: cfg.is_enabled,
          has_password: Boolean(cfg.pass),
          password_source: cfg.password_source,
          updated_at: cfg.updated_at,
        },
      });
    } catch (error) {
      console.error("Erro ao atualizar configurações SMTP:", error);
      res.status(500).json({ error: "Erro interno ao salvar configurações SMTP" });
    }
  });

  app.post("/api/admin/smtp-settings/test", requireAdmin, async (req, res) => {
    try {
      const { test_email, test_name } = req.body || {};
      const candidates = await getEffectiveSmtpCandidates();
      const cfg = candidates[0];

      if (!cfg.is_enabled) {
        return res.status(400).json({ error: "O envio SMTP está pausado. Ative a opção antes de testar." });
      }
      if (!candidates.some((c) => Boolean(c.pass))) {
        return res.status(400).json({ error: "Configure e salve a senha SMTP antes de testar a conexão." });
      }

      let verifiedCfg = cfg;
      let verifiedPort = cfg.port;
      let lastVerifyErr: any = null;
      let verifiedOk = false;

      verifyOuter: for (const candidate of candidates) {
        if (!candidate.pass) continue;
        const attempts = getSmtpAttemptPlan(candidate);
        for (let idx = 0; idx < attempts.length; idx++) {
          const attempt = attempts[idx];
          const transporter = createEmailTransporter(candidate, attempt);
          try {
            await transporter.verify();
            verifiedCfg = candidate;
            verifiedPort = attempt.port;
            verifiedOk = true;
            break verifyOuter;
          } catch (err: any) {
            lastVerifyErr = err;
            if (idx + 1 >= attempts.length || !isRetryableSmtpTransportError(err)) {
              break;
            }
          } finally {
            try {
              transporter.close();
            } catch {
              // Ignore transporter close errors
            }
          }
        }
      }
      if (!verifiedOk) {
        throw lastVerifyErr || new Error("Falha ao verificar conexão SMTP.");
      }

      if (typeof test_email === "string" && test_email.trim()) {
        const cleanTarget = test_email.trim().toLowerCase();
        if (!isValidEmail(cleanTarget)) {
          return res.status(400).json({ error: "Informe um e-mail de destino válido para o teste." });
        }
        const safeName = escapeHtml(sanitizeHeader(typeof test_name === "string" && test_name.trim() ? test_name : "Administrador"));
        const safeHost = escapeHtml(verifiedCfg.host);
        const dispatch = await dispatchTrackedEmail({
          userId: null,
          recipientEmail: cleanTarget,
          recipientName: typeof test_name === "string" && test_name.trim() ? test_name.trim() : "Administrador",
          emailType: "smtp_test",
          subject: "Teste de Configuração SMTP · travelSguide",
          textBody: `Conexão SMTP validada com sucesso (${verifiedCfg.host}:${verifiedPort}) para ${cleanTarget}.`,
          htmlBody: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden;">
              <div style="background: #0f172a; color: #fff; padding: 20px 24px;">
                <h2 style="margin: 0; font-size: 18px;">Conexão SMTP Verificada</h2>
              </div>
              <div style="padding: 24px; color: #18181b; font-size: 14px; line-height: 1.6;">
                <p>Olá, <strong>${safeName}</strong>!</p>
                <p>Este e-mail confirma que as configurações SMTP do painel administrativo da <strong>travelSguide</strong> estão funcionando corretamente.</p>
                <p style="margin: 12px 0; color: #52525b;"><strong>Servidor:</strong> ${safeHost}:${verifiedPort}</p>
              </div>
            </div>
          `,
        });

        if (!dispatch.sent) {
          return res.status(502).json({ error: dispatch.error_message || "Conexão verificada, mas falha ao enviar o e-mail de teste.", email_notification: dispatch });
        }
        return res.json({
          success: true,
          message: `Conexão SMTP verificada e e-mail de teste enviado para ${cleanTarget}!`,
          email_notification: dispatch,
        });
      }

      res.json({
        success: true,
        message: `Conexão autenticada com sucesso no servidor ${verifiedCfg.host}:${verifiedPort}!`,
      });
    } catch (error: any) {
      console.error("Erro ao testar conexão SMTP:", error?.message || error);
      res.status(400).json({ error: `Falha na conexão SMTP: ${error?.message || "Verifique servidor, porta e senha."}` });
    }
  });

  app.get("/api/admin/email-recipients", requireAdmin, async (req, res) => {
    try {
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      let result;
      if (q) {
        const pattern = `%${q}%`;
        result = await pool.query(
          `SELECT * FROM email_recipients
           WHERE name ILIKE $1 OR email ILIKE $1 OR COALESCE(notes, '') ILIKE $1 OR recipient_type ILIKE $1
           ORDER BY created_at DESC, id DESC`,
          [pattern]
        );
      } else {
        result = await pool.query("SELECT * FROM email_recipients ORDER BY created_at DESC, id DESC");
      }
      res.json(result.rows);
    } catch (error) {
      console.error("Erro ao listar destinatários de e-mail:", error);
      res.status(500).json({ error: "Erro ao carregar destinatários cadastrados" });
    }
  });

  app.post("/api/admin/email-recipients", requireAdmin, async (req, res) => {
    try {
      const { name, email, recipient_type, notes, is_active, send_welcome_email } = req.body || {};
      const cleanName = typeof name === "string" ? name.trim() : "";
      const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
      const safeType = ALLOWED_RECIPIENT_TYPES.has(String(recipient_type)) ? String(recipient_type) : "general";
      const cleanNotes = typeof notes === "string" ? notes.trim() : "";
      const activeFlag = is_active === false || is_active === 0 ? 0 : 1;

      if (!cleanName) {
        return res.status(400).json({ error: "Informe o nome do destinatário." });
      }
      if (!cleanEmail || !isValidEmail(cleanEmail)) {
        return res.status(400).json({ error: "Informe um endereço de e-mail válido para o destinatário." });
      }

      const insertRes = await pool.query(
        `INSERT INTO email_recipients (name, email, recipient_type, notes, is_active)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [cleanName, cleanEmail, safeType, cleanNotes, activeFlag]
      );
      let recipient = insertRes.rows[0];
      let email_notification = null;

      if (send_welcome_email) {
        const mappedRole = safeType === "guide" ? "guide" : safeType === "admin" ? "admin" : "traveler";
        email_notification = await sendWelcomeEmail({
          userId: null,
          name: recipient.name,
          email: recipient.email,
          role: mappedRole,
        });
        if (email_notification.sent) {
          const updated = await pool.query(
            "UPDATE email_recipients SET last_sent_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *",
            [recipient.id]
          );
          if (updated.rows[0]) recipient = updated.rows[0];
        }
      }

      res.status(201).json({ success: true, recipient, email_notification });
    } catch (error: any) {
      if (error.code === "23505") {
        return res.status(400).json({ error: "Este e-mail já está cadastrado na lista de destinatários." });
      }
      console.error("Erro ao cadastrar destinatário:", error);
      res.status(500).json({ error: "Erro ao cadastrar destinatário" });
    }
  });

  app.put("/api/admin/email-recipients/:id", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const recipientId = Number(id);
      if (!Number.isInteger(recipientId) || recipientId <= 0) {
        return res.status(400).json({ error: "Identificador de destinatário inválido." });
      }

      const existing = await pool.query("SELECT * FROM email_recipients WHERE id = $1", [recipientId]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Destinatário não encontrado." });
      }
      const current = existing.rows[0];
      const { name, email, recipient_type, notes, is_active } = req.body || {};

      const nextName = name !== undefined ? String(name).trim() : current.name;
      const nextEmail = email !== undefined ? String(email).trim().toLowerCase() : current.email;
      const nextType = recipient_type !== undefined
        ? (ALLOWED_RECIPIENT_TYPES.has(String(recipient_type)) ? String(recipient_type) : current.recipient_type)
        : current.recipient_type;
      const nextNotes = notes !== undefined ? String(notes).trim() : (current.notes || "");
      const nextActive = is_active !== undefined ? (is_active ? 1 : 0) : current.is_active;

      if (!nextName) {
        return res.status(400).json({ error: "O nome do destinatário não pode ficar vazio." });
      }
      if (!isValidEmail(nextEmail)) {
        return res.status(400).json({ error: "Informe um e-mail válido." });
      }

      const updated = await pool.query(
        `UPDATE email_recipients
         SET name = $1, email = $2, recipient_type = $3, notes = $4, is_active = $5, updated_at = CURRENT_TIMESTAMP
         WHERE id = $6
         RETURNING *`,
        [nextName, nextEmail, nextType, nextNotes, nextActive, recipientId]
      );

      res.json({ success: true, recipient: updated.rows[0] });
    } catch (error: any) {
      if (error.code === "23505") {
        return res.status(400).json({ error: "Já existe outro destinatário cadastrado com este e-mail." });
      }
      console.error("Erro ao atualizar destinatário:", error);
      res.status(500).json({ error: "Erro ao atualizar destinatário" });
    }
  });

  app.delete("/api/admin/email-recipients/:id", requireAdmin, async (req, res) => {
    try {
      const recipientId = Number(req.params.id);
      if (!Number.isInteger(recipientId) || recipientId <= 0) {
        return res.status(400).json({ error: "Identificador inválido." });
      }
      const result = await pool.query("DELETE FROM email_recipients WHERE id = $1 RETURNING id", [recipientId]);
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Destinatário não encontrado." });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao excluir destinatário:", error);
      res.status(500).json({ error: "Erro ao excluir destinatário" });
    }
  });

  app.post("/api/admin/email-recipients/:id/send", requireAdmin, async (req, res) => {
    try {
      const recipientId = Number(req.params.id);
      if (!Number.isInteger(recipientId) || recipientId <= 0) {
        return res.status(400).json({ error: "Identificador inválido." });
      }

      const existing = await pool.query("SELECT * FROM email_recipients WHERE id = $1", [recipientId]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Destinatário não encontrado." });
      }
      const recipient = existing.rows[0];
      if (!recipient.is_active) {
        return res.status(400).json({ error: "Este destinatário está pausado. Ative-o antes de enviar e-mails." });
      }

      const { mode, subject, message } = req.body || {};
      let email_notification;

      if (mode === "custom") {
        const cleanSubject = typeof subject === "string" ? sanitizeHeader(subject) : "";
        const cleanMessage = typeof message === "string" ? message.trim() : "";
        if (!cleanSubject || !cleanMessage) {
          return res.status(400).json({ error: "Assunto e mensagem são obrigatórios para envio personalizado." });
        }
        const safeName = escapeHtml(recipient.name);
        const safeSubjectHtml = escapeHtml(cleanSubject);
        const safeBodyHtml = escapeHtml(cleanMessage).replace(/\n/g, "<br/>");
        email_notification = await dispatchTrackedEmail({
          userId: null,
          recipientEmail: recipient.email,
          recipientName: recipient.name,
          emailType: "admin_manual",
          subject: cleanSubject,
          textBody: `Olá, ${recipient.name}!\n\n${cleanMessage}\n\nEquipe travelSguide`,
          htmlBody: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden;">
              <div style="background: #2563eb; padding: 24px 28px; color: #fff;">
                <p style="margin: 0 0 4px; font-size: 12px; opacity: 0.85;">travelSguide</p>
                <h1 style="margin: 0; font-size: 20px;">${safeSubjectHtml}</h1>
              </div>
              <div style="padding: 24px 28px; color: #18181b; font-size: 15px; line-height: 1.6;">
                <p>Olá, <strong>${safeName}</strong>!</p>
                <div>${safeBodyHtml}</div>
                <hr style="border: 0; border-top: 1px solid #e4e4e7; margin: 24px 0;">
                <p style="margin: 0; font-size: 12px; color: #71717a;">Enviado pela administração da travelSguide.</p>
              </div>
            </div>
          `,
        });
      } else {
        const mappedRole = recipient.recipient_type === "guide" ? "guide" : recipient.recipient_type === "admin" ? "admin" : "traveler";
        email_notification = await sendWelcomeEmail({
          userId: null,
          name: recipient.name,
          email: recipient.email,
          role: mappedRole,
        });
      }

      if (email_notification.sent) {
        await pool.query("UPDATE email_recipients SET last_sent_at = CURRENT_TIMESTAMP WHERE id = $1", [recipientId]);
      }

      res.json({ success: true, email_notification });
    } catch (error) {
      console.error("Erro ao enviar e-mail para destinatário:", error);
      res.status(500).json({ error: "Erro ao enviar e-mail para destinatário" });
    }
  });

  app.post("/api/verify/request", async (req, res) => {
    try {
      const { user_id, docs } = req.body;
      await pool.query(
        "UPDATE users SET verification_status = 'pending', verification_docs = $1 WHERE id = $2",
        [docs, user_id]
      );
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao solicitar verificação:", error);
      res.status(500).json({ error: "Erro ao solicitar verificação" });
    }
  });

  app.get("/api/admin/verifications", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(
        "SELECT id, name, email, verification_status, verification_docs FROM users WHERE verification_status = 'pending'"
      );
      res.json(result.rows);
    } catch (error) {
      console.error("Erro ao buscar verificações:", error);
      res.status(500).json({ error: "Erro ao buscar verificações" });
    }
  });

  app.post("/api/admin/verify/approve", requireAdmin, async (req, res) => {
    try {
      const userId = Number(req.body?.user_id);
      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ error: "Identificador de guia inválido." });
      }
      const updated = await pool.query(
        `UPDATE users
         SET is_verified = 1, verification_status = 'verified'
         WHERE id = $1 AND role != 'admin'
         RETURNING id, name, email, role, is_verified, verification_status, city, phone, pix_key, languages, specialties, bio`,
        [userId]
      );
      if (updated.rows.length === 0) {
        return res.status(404).json({ error: "Guia não encontrado." });
      }
      const guide = updated.rows[0];
      const cleanEmail = String(guide.email || "").trim().toLowerCase();
      if (isValidEmail(cleanEmail)) {
        await pool
          .query(
            "UPDATE guide_applications SET status = 'approved' WHERE LOWER(email) = $1 AND status != 'approved'",
            [cleanEmail]
          )
          .catch(() => undefined);
      }
      const email_notification = await sendGuideApplicationEmail(
        {
          id: guide.id,
          name: guide.name,
          email: guide.email,
          city: guide.city || "Não informada",
          phone: guide.phone || "",
          pix_key: guide.pix_key || "",
          languages: guide.languages || "",
          specialties: guide.specialties || "",
          experience: guide.bio || "",
        },
        "approved",
        { appBaseUrl: resolveEmailBaseUrl(req) }
      ).catch(() => null);
      res.json({ success: true, user: guide, email_notification });
    } catch (error) {
      console.error("Erro ao aprovar verificação:", error);
      res.status(500).json({ error: "Erro ao aprovar verificação" });
    }
  });

  app.post("/api/admin/verify/reject", requireAdmin, async (req, res) => {
    try {
      const userId = Number(req.body?.user_id);
      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ error: "Identificador de guia inválido." });
      }
      const updated = await pool.query(
        `UPDATE users
         SET is_verified = 0, verification_status = 'rejected'
         WHERE id = $1 AND role != 'admin'
         RETURNING id, name, email, role, is_verified, verification_status`,
        [userId]
      );
      if (updated.rows.length === 0) {
        return res.status(404).json({ error: "Guia não encontrado." });
      }
      const guide = updated.rows[0];
      const cleanEmail = String(guide.email || "").trim().toLowerCase();
      if (isValidEmail(cleanEmail)) {
        await pool
          .query(
            "UPDATE guide_applications SET status = 'rejected' WHERE LOWER(email) = $1",
            [cleanEmail]
          )
          .catch(() => undefined);
      }
      res.json({ success: true, user: guide });
    } catch (error) {
      console.error("Erro ao rejeitar verificação:", error);
      res.status(500).json({ error: "Erro ao rejeitar verificação" });
    }
  });

  // --- Photo Upload & Guide Photo Management API (Persisted in Neon PostgreSQL) ---
  app.post("/api/upload", requireAuth, async (req, res) => {
    try {
      const { base64, mimeType } = req.body || {};
      if (!base64 || typeof base64 !== "string") {
        return res.status(400).json({ error: "Dados da imagem não fornecidos" });
      }

      let cleanBase64 = base64;
      let ext = "jpg";
      let resolvedMime = mimeType || "image/jpeg";

      if (base64.includes(";base64,")) {
        const parts = base64.split(";base64,");
        cleanBase64 = parts[1];
        const mime = parts[0].replace("data:", "");
        if (mime) resolvedMime = mime;
        if (mime.includes("png")) ext = "png";
        else if (mime.includes("webp")) ext = "webp";
        else if (mime.includes("gif")) ext = "gif";
      } else if (mimeType) {
        if (mimeType.includes("png")) ext = "png";
        else if (mimeType.includes("webp")) ext = "webp";
        else if (mimeType.includes("gif")) ext = "gif";
      }

      const buffer = Buffer.from(cleanBase64, "base64");
      const safeName = `tour_photo_${Date.now()}_${Math.random().toString(36).substring(2, 8)}.${ext}`;

      // Persist image binary in Neon PostgreSQL so it survives restarts & scales across instances
      await pool.query(
        `INSERT INTO uploaded_media (filename, mime_type, data, size_bytes)
         VALUES ($1, $2, $3, $4)`,
        [safeName, resolvedMime, buffer, buffer.length]
      );

      // Also cache locally if filesystem is writable
      try {
        const filePath = path.join(uploadsDir, safeName);
        fs.writeFileSync(filePath, buffer);
      } catch (fsErr) {
        console.warn("Aviso: cache local de upload não gravado, imagem mantida no banco Neon:", fsErr);
      }

      const publicUrl = `/uploads/${safeName}`;
      res.json({ success: true, url: publicUrl, filename: safeName });
    } catch (error) {
      console.error("Erro no upload da imagem:", error);
      res.status(500).json({ error: "Erro ao salvar imagem no servidor" });
    }
  });

  app.post("/api/tours/:id/photos", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const authUser = (req as any).authUser as { id: number; email: string; role: string };
      const { photo_url } = req.body || {};
      if (!photo_url || typeof photo_url !== "string" || !photo_url.trim()) {
        return res.status(400).json({ error: "URL da foto é obrigatória" });
      }

      const tourRes = await pool.query("SELECT * FROM tours WHERE id = $1", [id]);
      if (tourRes.rows.length === 0) {
        return res.status(404).json({ error: "Passeio não encontrado" });
      }
      const tour = tourRes.rows[0];
      if (authUser.role !== "admin" && Number(tour.guide_id) !== Number(authUser.id)) {
        return res.status(403).json({ error: "Você não tem permissão para gerenciar fotos deste passeio." });
      }

      const currentPhotos = tour.image_url ? tour.image_url.split(",").map((s: string) => s.trim()).filter(Boolean) : [];
      if (!currentPhotos.includes(photo_url.trim())) {
        currentPhotos.push(photo_url.trim());
      }
      const updatedImageUrl = currentPhotos.join(",");
      await pool.query("UPDATE tours SET image_url = $1 WHERE id = $2", [updatedImageUrl, id]);

      res.json({ success: true, photos: currentPhotos, image_url: updatedImageUrl });
    } catch (error) {
      console.error("Erro ao adicionar foto ao passeio:", error);
      res.status(500).json({ error: "Erro ao adicionar foto" });
    }
  });

  app.delete("/api/tours/:id/photos", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const authUser = (req as any).authUser as { id: number; email: string; role: string };
      const { photo_url } = req.body || {};

      const tourRes = await pool.query("SELECT * FROM tours WHERE id = $1", [id]);
      if (tourRes.rows.length === 0) {
        return res.status(404).json({ error: "Passeio não encontrado" });
      }
      const tour = tourRes.rows[0];
      if (authUser.role !== "admin" && Number(tour.guide_id) !== Number(authUser.id)) {
        return res.status(403).json({ error: "Você não tem permissão para remover fotos deste passeio." });
      }

      let currentPhotos = tour.image_url ? tour.image_url.split(",").map((s: string) => s.trim()).filter(Boolean) : [];
      currentPhotos = currentPhotos.filter((p: string) => p !== (typeof photo_url === "string" ? photo_url.trim() : ""));

      const updatedImageUrl = currentPhotos.join(",");
      await pool.query("UPDATE tours SET image_url = $1 WHERE id = $2", [updatedImageUrl, id]);

      res.json({ success: true, photos: currentPhotos, image_url: updatedImageUrl });
    } catch (error) {
      console.error("Erro ao remover foto do passeio:", error);
      res.status(500).json({ error: "Erro ao remover foto" });
    }
  });

  // --- Real-Time Chat API (Tourist <-> Guide) ---
  const connectedUsers = new Map<number, Set<any>>();

  function sendWsToUser(userId: number, eventPayload: any) {
    const clients = connectedUsers.get(Number(userId));
    if (!clients || clients.size === 0) return;
    const raw = JSON.stringify(eventPayload);
    clients.forEach((client) => {
      if (client.readyState === 1) {
        client.send(raw);
      }
    });
  }

  function broadcastWsMessage(message: any, clientTempId?: string | number | null) {
    const eventObj: any = { type: "new_message", payload: message };
    if (clientTempId !== undefined && clientTempId !== null) {
      eventObj.clientTempId = clientTempId;
    }
    const rId = Number(message.receiver_id);
    const sId = Number(message.sender_id);

    sendWsToUser(rId, eventObj);
    if (sId !== rId) {
      sendWsToUser(sId, eventObj);
    }
  }

  app.get("/api/messages", async (req, res) => {
    try {
      const { user_id, with_user } = req.query;
      if (!user_id || !with_user) {
        return res.status(400).json({ error: "user_id e with_user são obrigatórios" });
      }

      const uid = Number(user_id);
      const withUid = Number(with_user);
      if (!Number.isFinite(uid) || !Number.isFinite(withUid) || uid <= 0 || withUid <= 0) {
        return res.status(400).json({ error: "Identificadores de usuário inválidos" });
      }

      // Mark unread messages sent by with_user to user_id as read
      const marked = await pool.query(
        `UPDATE messages SET is_read = 1 
         WHERE receiver_id = $1 AND sender_id = $2 AND is_read = 0
         RETURNING id`,
        [uid, withUid]
      );

      if (marked.rows.length > 0) {
        sendWsToUser(withUid, {
          type: "messages_read",
          reader_id: uid,
          with_user_id: withUid,
        });
      }

      // Unified conversation thread between sender and recipient across tours
      const messagesRes = await pool.query(
        `SELECT messages.*, tours.title as tour_title
         FROM messages
         LEFT JOIN tours ON messages.tour_id = tours.id
         WHERE (messages.sender_id = $1 AND messages.receiver_id = $2)
            OR (messages.sender_id = $2 AND messages.receiver_id = $1)
         ORDER BY messages.created_at ASC, messages.id ASC`,
        [uid, withUid]
      );
      res.json(messagesRes.rows);
    } catch (error) {
      console.error("Erro ao buscar mensagens:", error);
      res.status(500).json({ error: "Erro ao carregar mensagens" });
    }
  });

  app.post("/api/messages/mark-read", async (req, res) => {
    try {
      const { user_id, with_user } = req.body;
      const uid = Number(user_id);
      const withUid = Number(with_user);
      if (!Number.isFinite(uid) || !Number.isFinite(withUid)) {
        return res.status(400).json({ error: "user_id e with_user são obrigatórios" });
      }

      const marked = await pool.query(
        `UPDATE messages SET is_read = 1 
         WHERE receiver_id = $1 AND sender_id = $2 AND is_read = 0
         RETURNING id`,
        [uid, withUid]
      );

      if (marked.rows.length > 0) {
        sendWsToUser(withUid, {
          type: "messages_read",
          reader_id: uid,
          with_user_id: withUid,
        });
      }

      res.json({ success: true, updated: marked.rows.length });
    } catch (error) {
      console.error("Erro ao marcar mensagens como lidas:", error);
      res.status(500).json({ error: "Erro ao marcar mensagens como lidas" });
    }
  });

  app.post("/api/messages", async (req, res) => {
    try {
      const { tour_id, sender_id, receiver_id, sender_name, sender_role, content, clientTempId } = req.body;
      const sId = Number(sender_id);
      const rId = Number(receiver_id);

      if (!Number.isFinite(sId) || !Number.isFinite(rId) || sId <= 0 || rId <= 0 || !content || !content.trim()) {
        return res.status(400).json({ error: "Dados incompletos para envio de mensagem" });
      }

      if (sId === rId) {
        return res.status(400).json({ error: "Não é possível enviar mensagens para si mesmo." });
      }

      const usersCheck = await pool.query("SELECT id, name, role FROM users WHERE id IN ($1, $2)", [
        sId,
        rId,
      ]);
      const usersById = new Map<number, any>(usersCheck.rows.map((r: any) => [Number(r.id), r]));
      if (!usersById.has(sId)) {
        return res.status(401).json({ error: "Sessão inválida. Por favor, faça login novamente." });
      }
      if (!usersById.has(rId)) {
        return res.status(404).json({ error: "Destinatário não encontrado." });
      }

      const authoritativeSender = usersById.get(sId);
      const resolvedSenderName = authoritativeSender?.name || sender_name || "Usuário";
      const resolvedSenderRole = authoritativeSender?.role || sender_role || "traveler";

      let validTourId: number | null = null;
      if (tour_id) {
        const tourCheck = await pool.query("SELECT id FROM tours WHERE id = $1", [Number(tour_id)]);
        if (tourCheck.rows.length > 0) validTourId = tourCheck.rows[0].id;
      }

      const result = await pool.query(
        `INSERT INTO messages (tour_id, sender_id, receiver_id, sender_name, sender_role, content)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [validTourId, sId, rId, resolvedSenderName, resolvedSenderRole, content.trim()]
      );

      const msgRes = await pool.query(
        `SELECT messages.*, tours.title as tour_title
         FROM messages
         LEFT JOIN tours ON messages.tour_id = tours.id
         WHERE messages.id = $1`,
        [result.rows[0].id]
      );

      const newMessage = msgRes.rows[0];

      // WebSocket broadcast to both sender and recipient
      broadcastWsMessage(newMessage, clientTempId);

      res.json(newMessage);
    } catch (error) {
      console.error("Erro ao enviar mensagem:", error);
      res.status(500).json({ error: "Erro ao enviar mensagem" });
    }
  });

  app.get("/api/conversations", async (req, res) => {
    try {
      const { user_id } = req.query;
      if (!user_id) {
        return res.status(400).json({ error: "user_id é obrigatório" });
      }
      const uid = Number(user_id);
      if (!Number.isFinite(uid) || uid <= 0) {
        return res.status(400).json({ error: "user_id inválido" });
      }

      const rawContacts = await pool.query(
        `SELECT DISTINCT 
          CASE WHEN sender_id = $1 THEN receiver_id ELSE sender_id END as other_user_id,
          MAX(created_at) as last_activity
        FROM messages
        WHERE (sender_id = $1 OR receiver_id = $1)
          AND sender_id <> receiver_id
        GROUP BY other_user_id
        ORDER BY last_activity DESC`,
        [uid]
      );

      const conversations = await Promise.all(
        rawContacts.rows.map(async (c: any) => {
          const otherUserRes = await pool.query(
            "SELECT id, name, role, email, avatar, is_verified FROM users WHERE id = $1",
            [c.other_user_id]
          );
          if (otherUserRes.rows.length === 0) return null;
          const otherUser = otherUserRes.rows[0];

          const lastMsgRes = await pool.query(
            `SELECT messages.*, tours.title as tour_title
             FROM messages
             LEFT JOIN tours ON messages.tour_id = tours.id
             WHERE (sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1)
             ORDER BY created_at DESC, id DESC
             LIMIT 1`,
            [uid, c.other_user_id]
          );

          const unreadRes = await pool.query(
            `SELECT COUNT(*) as c FROM messages
             WHERE receiver_id = $1 AND sender_id = $2 AND is_read = 0`,
            [uid, c.other_user_id]
          );

          const lastMsg = lastMsgRes.rows[0] || null;

          return {
            other_user: otherUser,
            last_message: lastMsg,
            unread_count: parseInt(unreadRes.rows[0]?.c || "0", 10),
            tour_id: lastMsg?.tour_id || null,
            tour_title: lastMsg?.tour_title || null,
          };
        })
      );

      res.json(conversations.filter(Boolean));
    } catch (error) {
      console.error("Erro ao buscar conversas:", error);
      res.status(500).json({ error: "Erro ao carregar conversas" });
    }
  });

  app.get("/api/unread-messages-count", async (req, res) => {
    try {
      const { user_id } = req.query;
      if (!user_id) return res.json({ count: 0 });
      const unread = await pool.query(
        "SELECT COUNT(*) as c FROM messages WHERE receiver_id = $1 AND sender_id <> $1 AND is_read = 0",
        [Number(user_id)]
      );
      res.json({ count: parseInt(unread.rows[0]?.c || "0", 10) });
    } catch (error) {
      res.json({ count: 0 });
    }
  });

  // --- Admin Complete Users CRUD (Travelers, Guides & Admins) ---
  app.get("/api/admin/users", requireAdmin, async (req, res) => {
    try {
      const roleFilter = typeof req.query.role === "string" ? req.query.role.trim().toLowerCase() : "";
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

      const params: any[] = [];
      const whereParts: string[] = [];

      if (roleFilter && ["traveler", "guide", "admin"].includes(roleFilter)) {
        params.push(roleFilter);
        whereParts.push(`users.role = $${params.length}`);
      }
      if (q) {
        params.push(`%${q}%`);
        whereParts.push(`(users.name ILIKE $${params.length} OR users.email ILIKE $${params.length} OR COALESCE(users.city, '') ILIKE $${params.length})`);
      }

      const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(" AND ")}` : "";

      const result = await pool.query(
        `SELECT 
           users.id, users.name, users.email, users.role, users.pix_key, users.is_verified,
           users.verification_status, users.verification_docs, users.provider, users.avatar,
           users.bio, users.city, users.phone, users.cadastur, users.languages, users.specialties,
           users.created_at,
           COUNT(DISTINCT tours.id)::int as tours_count,
           COUNT(DISTINCT bookings.id)::int as bookings_count
         FROM users
         LEFT JOIN tours ON tours.guide_id = users.id
         LEFT JOIN bookings ON bookings.traveler_id = users.id
         ${whereSql}
         GROUP BY users.id
         ORDER BY users.id DESC`,
        params
      );
      res.json(result.rows);
    } catch (error) {
      console.error("Erro ao listar usuários no admin:", error);
      res.status(500).json({ error: "Erro ao buscar usuários" });
    }
  });

  app.post("/api/admin/users", requireAdmin, async (req, res) => {
    try {
      const {
        name, email, password, role, pix_key, avatar, bio, city, phone,
        cadastur, languages, specialties, is_verified
      } = req.body || {};

      const cleanName = typeof name === "string" ? name.trim() : "";
      const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
      const cleanPass = typeof password === "string" ? password : "";
      const safeRole = role === "guide" ? "guide" : role === "admin" ? "admin" : "traveler";

      if (!cleanName || !cleanEmail || !isValidEmail(cleanEmail)) {
        return res.status(400).json({ error: "Informe nome e e-mail válido." });
      }
      if (cleanPass.length < 4 || cleanPass.length > 128) {
        return res.status(400).json({ error: "A senha deve ter entre 4 e 128 caracteres." });
      }

      const passHash = hashPasscodeScrypt(cleanPass);
      const verifiedInt = is_verified ? 1 : (safeRole === "admin" ? 1 : 0);
      const verStatus = verifiedInt === 1 ? "verified" : "none";

      const inserted = await pool.query(
        `INSERT INTO users (
           name, email, password, role, pix_key, avatar, bio, city, phone,
           cadastur, languages, specialties, is_verified, verification_status, provider
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'local')
         RETURNING ${SAFE_USER_RETURNING}`,
        [
          cleanName, cleanEmail, passHash, safeRole,
          pix_key || "", avatar || "", bio || "", city || "", phone || "",
          cadastur || "", languages || "", specialties || "",
          verifiedInt, verStatus
        ]
      );

      res.status(201).json({
        success: true,
        user: { ...inserted.rows[0], tours_count: 0, bookings_count: 0 },
      });
    } catch (error: any) {
      if (error.code === "23505") {
        return res.status(400).json({ error: "Este e-mail já está cadastrado na plataforma." });
      }
      console.error("Erro ao criar usuário no admin:", error);
      res.status(500).json({ error: "Erro ao criar usuário" });
    }
  });

  app.put("/api/admin/users/:id", requireAdmin, async (req, res) => {
    try {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ error: "Identificador de usuário inválido." });
      }

      const existing = await pool.query("SELECT * FROM users WHERE id = $1", [userId]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Usuário não encontrado." });
      }
      const cur = existing.rows[0];
      const {
        name, email, password, role, pix_key, avatar, bio, city, phone,
        cadastur, languages, specialties, is_verified, verification_status
      } = req.body || {};

      const nextName = name !== undefined ? String(name).trim() : cur.name;
      const nextEmail = email !== undefined ? String(email).trim().toLowerCase() : cur.email;
      const nextRole = role !== undefined && ["traveler", "guide", "admin"].includes(String(role)) ? String(role) : cur.role;
      if (!nextName || !isValidEmail(nextEmail)) {
        return res.status(400).json({ error: "Informe nome e e-mail válido." });
      }

      let nextPass = cur.password;
      if (typeof password === "string" && password.trim() !== "") {
        if (password.length < 4 || password.length > 128) {
          return res.status(400).json({ error: "A nova senha deve ter entre 4 e 128 caracteres." });
        }
        nextPass = hashPasscodeScrypt(password);
      }

      const nextVerified = is_verified !== undefined ? (is_verified ? 1 : 0) : cur.is_verified;
      const nextVerStatus = verification_status !== undefined
        ? String(verification_status)
        : (is_verified !== undefined ? (nextVerified === 1 ? "verified" : "none") : cur.verification_status);

      const updated = await pool.query(
        `UPDATE users
         SET name = $1, email = $2, password = $3, role = $4, pix_key = $5, avatar = $6,
             bio = $7, city = $8, phone = $9, cadastur = $10, languages = $11,
             specialties = $12, is_verified = $13, verification_status = $14
         WHERE id = $15
         RETURNING ${SAFE_USER_RETURNING}`,
        [
          nextName,
          nextEmail,
          nextPass,
          nextRole,
          pix_key !== undefined ? pix_key : cur.pix_key,
          avatar !== undefined ? avatar : cur.avatar,
          bio !== undefined ? bio : cur.bio,
          city !== undefined ? city : cur.city,
          phone !== undefined ? phone : cur.phone,
          cadastur !== undefined ? cadastur : cur.cadastur,
          languages !== undefined ? languages : cur.languages,
          specialties !== undefined ? specialties : cur.specialties,
          nextVerified,
          nextVerStatus,
          userId,
        ]
      );

      res.json({ success: true, user: updated.rows[0] });
    } catch (error: any) {
      if (error.code === "23505") {
        return res.status(400).json({ error: "Outro usuário já utiliza este e-mail." });
      }
      console.error("Erro ao atualizar usuário no admin:", error);
      res.status(500).json({ error: "Erro ao atualizar usuário" });
    }
  });

  app.delete("/api/admin/users/:id", requireAdmin, async (req, res) => {
    try {
      const userId = Number(req.params.id);
      const adminUser = (req as any).adminUser;
      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ error: "Identificador de usuário inválido." });
      }
      if (adminUser && Number(adminUser.id) === userId) {
        return res.status(400).json({ error: "Você não pode excluir a sua própria conta administrativa conectada." });
      }
      const deleted = await pool.query("DELETE FROM users WHERE id = $1 RETURNING id", [userId]);
      if (deleted.rows.length === 0) {
        return res.status(404).json({ error: "Usuário não encontrado." });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao excluir usuário no admin:", error);
      res.status(500).json({ error: "Erro ao excluir usuário" });
    }
  });

  // --- Admin Messages & Chat Moderation CRUD ---
  app.get("/api/admin/messages", requireAdmin, async (req, res) => {
    try {
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      const params: any[] = [];
      let whereSql = "";
      if (q) {
        params.push(`%${q}%`);
        whereSql = `WHERE messages.content ILIKE $1
          OR sender.name ILIKE $1 OR receiver.name ILIKE $1
          OR sender.email ILIKE $1 OR receiver.email ILIKE $1
          OR COALESCE(tours.title, '') ILIKE $1`;
      }
      const result = await pool.query(
        `SELECT 
           messages.*,
           sender.name as sender_current_name,
           sender.email as sender_email,
           sender.role as sender_current_role,
           receiver.name as receiver_name,
           receiver.email as receiver_email,
           receiver.role as receiver_role,
           tours.title as tour_title
         FROM messages
         JOIN users as sender ON messages.sender_id = sender.id
         JOIN users as receiver ON messages.receiver_id = receiver.id
         LEFT JOIN tours ON messages.tour_id = tours.id
         ${whereSql}
         ORDER BY messages.created_at DESC, messages.id DESC
         LIMIT 300`,
        params
      );
      res.json(result.rows);
    } catch (error) {
      console.error("Erro ao listar mensagens no admin:", error);
      res.status(500).json({ error: "Erro ao buscar mensagens" });
    }
  });

  app.post("/api/admin/messages", requireAdmin, async (req, res) => {
    try {
      const { sender_id, receiver_id, tour_id, content } = req.body || {};
      const adminUser = (req as any).adminUser;
      const sId = sender_id ? Number(sender_id) : Number(adminUser?.id);
      const rId = Number(receiver_id);
      const cleanContent = typeof content === "string" ? content.trim() : "";

      if (!Number.isInteger(sId) || sId <= 0 || !Number.isInteger(rId) || rId <= 0 || !cleanContent) {
        return res.status(400).json({ error: "Remetente, destinatário e conteúdo são obrigatórios." });
      }
      if (sId === rId) {
        return res.status(400).json({ error: "Remetente e destinatário precisam ser usuários diferentes." });
      }

      const usersCheck = await pool.query("SELECT id, name, role FROM users WHERE id IN ($1, $2)", [sId, rId]);
      const usersById = new Map<number, any>(usersCheck.rows.map((u: any) => [Number(u.id), u]));
      if (!usersById.has(sId) || !usersById.has(rId)) {
        return res.status(404).json({ error: "Remetente ou destinatário não encontrado." });
      }

      let validTourId: number | null = null;
      if (tour_id) {
        const tRes = await pool.query("SELECT id FROM tours WHERE id = $1", [Number(tour_id)]);
        if (tRes.rows.length > 0) validTourId = tRes.rows[0].id;
      }

      const sUser = usersById.get(sId);
      const ins = await pool.query(
        `INSERT INTO messages (tour_id, sender_id, receiver_id, sender_name, sender_role, content)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [validTourId, sId, rId, sUser.name, sUser.role, cleanContent]
      );

      const joined = await pool.query(
        `SELECT 
           messages.*,
           sender.name as sender_current_name,
           sender.email as sender_email,
           sender.role as sender_current_role,
           receiver.name as receiver_name,
           receiver.email as receiver_email,
           receiver.role as receiver_role,
           tours.title as tour_title
         FROM messages
         JOIN users as sender ON messages.sender_id = sender.id
         JOIN users as receiver ON messages.receiver_id = receiver.id
         LEFT JOIN tours ON messages.tour_id = tours.id
         WHERE messages.id = $1`,
        [ins.rows[0].id]
      );
      const newMessage = joined.rows[0];
      broadcastWsMessage(newMessage);
      res.status(201).json({ success: true, message: newMessage });
    } catch (error) {
      console.error("Erro ao enviar mensagem pelo admin:", error);
      res.status(500).json({ error: "Erro ao enviar mensagem" });
    }
  });

  app.put("/api/admin/messages/:id", requireAdmin, async (req, res) => {
    try {
      const msgId = Number(req.params.id);
      if (!Number.isInteger(msgId) || msgId <= 0) {
        return res.status(400).json({ error: "Identificador de mensagem inválido." });
      }
      const existing = await pool.query("SELECT * FROM messages WHERE id = $1", [msgId]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Mensagem não encontrada." });
      }
      const cur = existing.rows[0];
      const { content, is_read } = req.body || {};
      const nextContent = content !== undefined ? String(content).trim() : cur.content;
      if (!nextContent) {
        return res.status(400).json({ error: "O conteúdo da mensagem não pode ficar vazio." });
      }
      const nextRead = is_read !== undefined ? (is_read ? 1 : 0) : cur.is_read;

      await pool.query("UPDATE messages SET content = $1, is_read = $2 WHERE id = $3", [nextContent, nextRead, msgId]);

      const joined = await pool.query(
        `SELECT 
           messages.*,
           sender.name as sender_current_name,
           sender.email as sender_email,
           sender.role as sender_current_role,
           receiver.name as receiver_name,
           receiver.email as receiver_email,
           receiver.role as receiver_role,
           tours.title as tour_title
         FROM messages
         JOIN users as sender ON messages.sender_id = sender.id
         JOIN users as receiver ON messages.receiver_id = receiver.id
         LEFT JOIN tours ON messages.tour_id = tours.id
         WHERE messages.id = $1`,
        [msgId]
      );
      res.json({ success: true, message: joined.rows[0] });
    } catch (error) {
      console.error("Erro ao atualizar mensagem no admin:", error);
      res.status(500).json({ error: "Erro ao atualizar mensagem" });
    }
  });

  app.delete("/api/admin/messages/:id", requireAdmin, async (req, res) => {
    try {
      const msgId = Number(req.params.id);
      if (!Number.isInteger(msgId) || msgId <= 0) {
        return res.status(400).json({ error: "Identificador inválido." });
      }
      const deleted = await pool.query("DELETE FROM messages WHERE id = $1 RETURNING id", [msgId]);
      if (deleted.rows.length === 0) {
        return res.status(404).json({ error: "Mensagem não encontrada." });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao excluir mensagem:", error);
      res.status(500).json({ error: "Erro ao excluir mensagem" });
    }
  });

  app.delete("/api/admin/conversations", requireAdmin, async (req, res) => {
    try {
      const uA = Number(req.query.user_a ?? req.body?.user_a);
      const uB = Number(req.query.user_b ?? req.body?.user_b);
      if (!Number.isInteger(uA) || uA <= 0 || !Number.isInteger(uB) || uB <= 0) {
        return res.status(400).json({ error: "Informe os dois usuários da conversa." });
      }
      const deleted = await pool.query(
        `DELETE FROM messages
         WHERE (sender_id = $1 AND receiver_id = $2)
            OR (sender_id = $2 AND receiver_id = $1)
         RETURNING id`,
        [uA, uB]
      );
      res.json({ success: true, deleted_count: deleted.rows.length });
    } catch (error) {
      console.error("Erro ao excluir conversa:", error);
      res.status(500).json({ error: "Erro ao excluir conversa" });
    }
  });

  // --- Admin Uploaded Media CRUD ---
  app.get("/api/admin/media", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT id, filename, mime_type, size_bytes, created_at
         FROM uploaded_media
         ORDER BY created_at DESC, id DESC`
      );
      res.json(
        result.rows.map((m: any) => ({
          ...m,
          url: `/uploads/${m.filename}`,
        }))
      );
    } catch (error) {
      console.error("Erro ao listar mídias no admin:", error);
      res.status(500).json({ error: "Erro ao buscar mídias enviadas" });
    }
  });

  app.post("/api/admin/media", requireAdmin, async (req, res) => {
    try {
      const { base64, filename, mimeType } = req.body || {};
      if (!base64 || typeof base64 !== "string") {
        return res.status(400).json({ error: "Dados da imagem não fornecidos" });
      }

      let cleanBase64 = base64;
      let ext = "jpg";
      let resolvedMime = typeof mimeType === "string" && mimeType ? mimeType : "image/jpeg";

      if (base64.includes(";base64,")) {
        const parts = base64.split(";base64,");
        cleanBase64 = parts[1];
        const mime = parts[0].replace("data:", "");
        if (mime) resolvedMime = mime;
        if (mime.includes("png")) ext = "png";
        else if (mime.includes("webp")) ext = "webp";
        else if (mime.includes("gif")) ext = "gif";
      } else if (resolvedMime.includes("png")) ext = "png";
      else if (resolvedMime.includes("webp")) ext = "webp";
      else if (resolvedMime.includes("gif")) ext = "gif";

      const rawCustom = typeof filename === "string" ? filename.trim() : "";
      const sanitizedBase = rawCustom
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 80);
      const safeName = sanitizedBase
        ? (/\.(png|jpe?g|webp|gif)$/i.test(sanitizedBase) ? sanitizedBase : `${sanitizedBase}.${ext}`)
        : `admin_media_${Date.now()}_${Math.random().toString(36).substring(2, 8)}.${ext}`;

      const buffer = Buffer.from(cleanBase64, "base64");
      const finalName = await (async () => {
        const dup = await pool.query("SELECT id FROM uploaded_media WHERE filename = $1", [safeName]);
        if (dup.rows.length > 0) {
          return `${Date.now()}_${safeName}`;
        }
        return safeName;
      })();

      const ins = await pool.query(
        `INSERT INTO uploaded_media (filename, mime_type, data, size_bytes)
         VALUES ($1, $2, $3, $4)
         RETURNING id, filename, mime_type, size_bytes, created_at`,
        [finalName, resolvedMime, buffer, buffer.length]
      );

      try {
        fs.writeFileSync(path.join(uploadsDir, finalName), buffer);
      } catch {
        // Cache em disco opcional
      }

      const item = ins.rows[0];
      res.status(201).json({ success: true, media: { ...item, url: `/uploads/${item.filename}` } });
    } catch (error) {
      console.error("Erro ao cadastrar mídia no admin:", error);
      res.status(500).json({ error: "Erro ao salvar mídia" });
    }
  });

  app.put("/api/admin/media/:id", requireAdmin, async (req, res) => {
    try {
      const mediaId = Number(req.params.id);
      if (!Number.isInteger(mediaId) || mediaId <= 0) {
        return res.status(400).json({ error: "Identificador de mídia inválido." });
      }
      const existing = await pool.query(
        "SELECT id, filename, mime_type, size_bytes, created_at FROM uploaded_media WHERE id = $1",
        [mediaId]
      );
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Mídia não encontrada." });
      }
      const cur = existing.rows[0];
      const rawName = typeof req.body?.filename === "string" ? req.body.filename.trim() : "";
      const sanitized = rawName.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^_+|_+$/g, "").slice(0, 100);
      if (!sanitized) {
        return res.status(400).json({ error: "Informe um nome de arquivo válido." });
      }
      const curExt = path.extname(cur.filename) || ".jpg";
      const finalName = path.extname(sanitized) ? sanitized : `${sanitized}${curExt}`;

      const updated = await pool.query(
        `UPDATE uploaded_media SET filename = $1 WHERE id = $2
         RETURNING id, filename, mime_type, size_bytes, created_at`,
        [finalName, mediaId]
      );

      try {
        const oldPath = path.join(uploadsDir, cur.filename);
        const newPath = path.join(uploadsDir, finalName);
        if (fs.existsSync(oldPath) && !fs.existsSync(newPath)) {
          fs.renameSync(oldPath, newPath);
        }
      } catch {
        // Ignora erro de cache local
      }

      const item = updated.rows[0];
      res.json({ success: true, media: { ...item, url: `/uploads/${item.filename}` } });
    } catch (error: any) {
      if (error.code === "23505") {
        return res.status(400).json({ error: "Já existe um arquivo com este nome." });
      }
      console.error("Erro ao renomear mídia:", error);
      res.status(500).json({ error: "Erro ao atualizar mídia" });
    }
  });

  app.delete("/api/admin/media/:id", requireAdmin, async (req, res) => {
    try {
      const mediaId = Number(req.params.id);
      if (!Number.isInteger(mediaId) || mediaId <= 0) {
        return res.status(400).json({ error: "Identificador de mídia inválido." });
      }
      const deleted = await pool.query("DELETE FROM uploaded_media WHERE id = $1 RETURNING filename", [mediaId]);
      if (deleted.rows.length === 0) {
        return res.status(404).json({ error: "Mídia não encontrada." });
      }
      try {
        const localPath = path.join(uploadsDir, deleted.rows[0].filename);
        if (fs.existsSync(localPath)) fs.unlinkSync(localPath);
      } catch {
        // Ignora remoção do cache local
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao excluir mídia:", error);
      res.status(500).json({ error: "Erro ao excluir mídia" });
    }
  });

  // --- Institutional Pages / CMS (Public Read + Admin Full CRUD) ---
  const parsePageRow = (row: any) => {
    let parsedContent: any = {};
    try {
      parsedContent = row.content_json ? JSON.parse(row.content_json) : {};
    } catch {
      parsedContent = {};
    }
    return {
      ...row,
      content: parsedContent,
    };
  };

  app.get("/api/pages", async (req, res) => {
    try {
      const result = await pool.query(
        "SELECT * FROM site_pages WHERE is_published = 1 ORDER BY id ASC"
      );
      res.json(result.rows.map(parsePageRow));
    } catch (error) {
      console.error("Erro ao listar páginas públicas:", error);
      res.status(500).json({ error: "Erro ao carregar páginas públicas" });
    }
  });

  app.get("/api/pages/:slug", async (req, res) => {
    try {
      const cleanSlug = String(req.params.slug || "").trim().toLowerCase();
      const result = await pool.query(
        "SELECT * FROM site_pages WHERE slug = $1 AND is_published = 1 LIMIT 1",
        [cleanSlug]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Página não encontrada." });
      }
      res.json(parsePageRow(result.rows[0]));
    } catch (error) {
      console.error("Erro ao buscar página pública:", error);
      res.status(500).json({ error: "Erro ao carregar página" });
    }
  });

  app.get("/api/admin/pages", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query("SELECT * FROM site_pages ORDER BY id ASC");
      res.json(result.rows.map(parsePageRow));
    } catch (error) {
      console.error("Erro ao listar páginas no admin:", error);
      res.status(500).json({ error: "Erro ao listar páginas" });
    }
  });

  app.post("/api/admin/pages", requireAdmin, async (req, res) => {
    try {
      const { slug, title, subtitle, hero_image_url, content, content_json, is_published } = req.body || {};
      const cleanSlug = typeof slug === "string"
        ? slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "")
        : "";
      const cleanTitle = typeof title === "string" ? title.trim() : "";
      if (!cleanSlug || !cleanTitle) {
        return res.status(400).json({ error: "Slug e título são obrigatórios." });
      }
      const serializedContent = content !== undefined
        ? JSON.stringify(content)
        : (typeof content_json === "string" ? content_json : "{}");
      const pubFlag = is_published === false || is_published === 0 ? 0 : 1;

      const ins = await pool.query(
        `INSERT INTO site_pages (slug, title, subtitle, hero_image_url, content_json, is_published)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [cleanSlug, cleanTitle, subtitle ? String(subtitle).trim() : "", hero_image_url ? String(hero_image_url).trim() : "", serializedContent, pubFlag]
      );
      res.status(201).json({ success: true, page: parsePageRow(ins.rows[0]) });
    } catch (error: any) {
      if (error.code === "23505") {
        return res.status(400).json({ error: "Já existe uma página cadastrada com este slug." });
      }
      console.error("Erro ao criar página no admin:", error);
      res.status(500).json({ error: "Erro ao criar página" });
    }
  });

  app.put("/api/admin/pages/:slug", requireAdmin, async (req, res) => {
    try {
      const cleanSlug = String(req.params.slug || "").trim().toLowerCase();
      const existing = await pool.query("SELECT * FROM site_pages WHERE slug = $1", [cleanSlug]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Página não encontrada." });
      }
      const cur = existing.rows[0];
      const { title, subtitle, hero_image_url, content, content_json, is_published } = req.body || {};
      const nextTitle = title !== undefined ? String(title).trim() : cur.title;
      if (!nextTitle) {
        return res.status(400).json({ error: "O título da página não pode ficar vazio." });
      }
      const nextSubtitle = subtitle !== undefined ? String(subtitle).trim() : (cur.subtitle || "");
      const nextHero = hero_image_url !== undefined ? String(hero_image_url).trim() : (cur.hero_image_url || "");
      const nextContentJson = content !== undefined
        ? JSON.stringify(content)
        : (content_json !== undefined ? String(content_json) : cur.content_json);
      const nextPub = is_published !== undefined ? (is_published ? 1 : 0) : cur.is_published;

      const updated = await pool.query(
        `UPDATE site_pages
         SET title = $1, subtitle = $2, hero_image_url = $3, content_json = $4, is_published = $5, updated_at = CURRENT_TIMESTAMP
         WHERE slug = $6
         RETURNING *`,
        [nextTitle, nextSubtitle, nextHero, nextContentJson, nextPub, cleanSlug]
      );
      res.json({ success: true, page: parsePageRow(updated.rows[0]) });
    } catch (error) {
      console.error("Erro ao atualizar página no admin:", error);
      res.status(500).json({ error: "Erro ao atualizar página" });
    }
  });

  app.delete("/api/admin/pages/:slug", requireAdmin, async (req, res) => {
    try {
      const cleanSlug = String(req.params.slug || "").trim().toLowerCase();
      const coreSlugs = new Set(["home", "about", "help", "terms", "privacy"]);
      if (coreSlugs.has(cleanSlug)) {
        return res.status(400).json({
          error: "Páginas principais do sistema não podem ser excluídas, apenas editadas ou despublicadas.",
        });
      }
      const deleted = await pool.query("DELETE FROM site_pages WHERE slug = $1 RETURNING id", [cleanSlug]);
      if (deleted.rows.length === 0) {
        return res.status(404).json({ error: "Página não encontrada." });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao excluir página:", error);
      res.status(500).json({ error: "Erro ao excluir página" });
    }
  });

  app.all("/api/*", (_req, res) => {
    res.status(404).json({ error: "Endpoint não encontrado" });
  });

  app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err?.type === "entity.too.large") {
      return res.status(413).json({
        error: "Arquivo ou requisição muito grande. Reduza o tamanho da imagem (máximo recomendado de 3 MB) e tente novamente.",
      });
    }
    if (err) {
      console.error("Erro não tratado na API:", err);
      return res.status(err.status || 500).json({ error: "Erro interno no servidor" });
    }
    next();
  });

  return { app, connectedUsers, sendWsToUser, broadcastWsMessage };
}

let cachedAppPromise: Promise<ReturnType<typeof createApp> extends Promise<infer T> ? T : never> | null = null;

async function getServerBundle(options?: { deferDbWarmup?: boolean }) {
  if (!cachedAppPromise) {
    cachedAppPromise = createApp(options).catch((err) => {
      cachedAppPromise = null;
      throw err;
    });
  }
  return cachedAppPromise;
}

export async function getExpressApp() {
  const bundle = await getServerBundle();
  return bundle.app;
}

export default async function handler(req: any, res: any) {
  const app = await getExpressApp();
  return app(req, res);
}

async function startServer() {
  const { app, connectedUsers, sendWsToUser, broadcastWsMessage } = await getServerBundle({
    deferDbWarmup: true,
  });
  const PORT = Number(process.env.PORT) || 3000;
  const distDir = path.join(projectRoot, "dist");
  const distIndexPath = path.join(distDir, "index.html");
  const isExplicitDev = process.env.npm_lifecycle_event === "dev" || process.env.VITE_DEV_SERVER === "true";
  const useViteDev = process.env.NODE_ENV !== "production" && (isExplicitDev || !fs.existsSync(distIndexPath));

  // Vite middleware only in dev; otherwise serve prebuilt static dist/ immediately
  if (useViteDev) {
    const vitePkg = "vite";
    const { createServer: createViteServer } = (await import(/* @vite-ignore */ vitePkg)) as typeof import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        return res.status(404).json({ error: "Endpoint não encontrado" });
      }
      if (!fs.existsSync(distIndexPath)) {
        return res.status(200).send("travelSguide server ready");
      }
      res.sendFile(distIndexPath);
    });
  }

  const server = http.createServer(app);
  const wsPkg = "ws";
  const { WebSocketServer, WebSocket } = (await import(/* @vite-ignore */ wsPkg)) as typeof import("ws");
  const wss = new WebSocketServer({ server, path: "/ws/chat" });

  wss.on("connection", (ws, req) => {
    let currentUserId: number | null = null;

    const registerUserSocket = (uid: number) => {
      if (!Number.isFinite(uid) || uid <= 0) return;
      if (currentUserId && currentUserId !== uid && connectedUsers.has(currentUserId)) {
        connectedUsers.get(currentUserId)!.delete(ws);
      }
      currentUserId = uid;
      if (!connectedUsers.has(currentUserId)) {
        connectedUsers.set(currentUserId, new Set());
      }
      connectedUsers.get(currentUserId)!.add(ws);
    };

    try {
      const reqUrl = new URL(req.url || "/ws/chat", "http://localhost");
      const queryUid = Number(reqUrl.searchParams.get("userId"));
      if (Number.isFinite(queryUid) && queryUid > 0) {
        registerUserSocket(queryUid);
      }
    } catch {
      // Ignore malformed URL query
    }

    ws.on("message", async (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === "ping") {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "pong" }));
          }
          return;
        }

        if (msg.type === "auth") {
          const uid = Number(msg.userId);
          if (Number.isFinite(uid) && uid > 0) {
            registerUserSocket(uid);
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "auth_ok", userId: uid }));
            }
          }
        } else if (msg.type === "mark_read") {
          const uid = Number(msg.userId || currentUserId);
          const withUid = Number(msg.withUserId);
          if (Number.isFinite(uid) && Number.isFinite(withUid) && uid > 0 && withUid > 0) {
            const marked = await pool.query(
              `UPDATE messages SET is_read = 1 
               WHERE receiver_id = $1 AND sender_id = $2 AND is_read = 0
               RETURNING id`,
              [uid, withUid]
            );
            if (marked.rows.length > 0) {
              sendWsToUser(withUid, {
                type: "messages_read",
                reader_id: uid,
                with_user_id: withUid,
              });
            }
          }
        } else if (msg.type === "chat_message") {
          const payload = msg.payload || {};
          const { tour_id, sender_id, receiver_id, sender_name, sender_role, content, clientTempId } = payload;
          const sId = Number(sender_id || currentUserId);
          const rId = Number(receiver_id);

          if (!Number.isFinite(sId) || !Number.isFinite(rId) || sId <= 0 || rId <= 0 || !content?.trim()) {
            ws.send(JSON.stringify({ type: "chat_error", error: "Dados incompletos para envio.", clientTempId }));
            return;
          }

          if (sId === rId) {
            ws.send(JSON.stringify({ type: "chat_error", error: "Não é possível enviar mensagens para si mesmo.", clientTempId }));
            return;
          }

          registerUserSocket(sId);

          const usersCheck = await pool.query("SELECT id, name, role FROM users WHERE id IN ($1, $2)", [
            sId,
            rId,
          ]);
          const usersById = new Map<number, any>(usersCheck.rows.map((r: any) => [Number(r.id), r]));
          if (!usersById.has(sId) || !usersById.has(rId)) {
            ws.send(JSON.stringify({ type: "chat_error", error: "Remetente ou destinatário não encontrado.", clientTempId }));
            return;
          }

          const authSender = usersById.get(sId);
          const resolvedName = authSender?.name || sender_name || "Usuário";
          const resolvedRole = authSender?.role || sender_role || "traveler";

          let validTourId: number | null = null;
          if (tour_id) {
            const tourCheck = await pool.query("SELECT id FROM tours WHERE id = $1", [Number(tour_id)]);
            if (tourCheck.rows.length > 0) validTourId = tourCheck.rows[0].id;
          }

          const resInsert = await pool.query(
            `INSERT INTO messages (tour_id, sender_id, receiver_id, sender_name, sender_role, content)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id`,
            [validTourId, sId, rId, resolvedName, resolvedRole, content.trim()]
          );

          const insertedRes = await pool.query(
            `SELECT messages.*, tours.title as tour_title
             FROM messages
             LEFT JOIN tours ON messages.tour_id = tours.id
             WHERE messages.id = $1`,
            [resInsert.rows[0].id]
          );

          const inserted = insertedRes.rows[0];
          if (inserted) {
            broadcastWsMessage(inserted, clientTempId);
          }
        }
      } catch (err) {
        console.error("WS message error:", err);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "chat_error", error: "Erro ao processar mensagem no servidor." }));
        }
      }
    });

    ws.on("close", () => {
      if (currentUserId && connectedUsers.has(currentUserId)) {
        connectedUsers.get(currentUserId)!.delete(ws);
        if (connectedUsers.get(currentUserId)!.size === 0) {
          connectedUsers.delete(currentUserId);
        }
      }
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    setImmediate(() => {
      void ensureDatabaseInitialized().catch((err) => {
        console.error("Aviso: falha na inicialização inicial do banco:", err);
      });
    });
  });

  const gracefulShutdown = (signal: string) => {
    console.log(`Recebido sinal ${signal}, encerrando servidor HTTP...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => gracefulShutdown("SIGINT"));
}

const entryScript = process.argv[1] ? path.resolve(process.argv[1]) : "";
const isMainServerEntry =
  !isVercel &&
  Boolean(entryScript) &&
  (entryScript === path.resolve(__filename) ||
    entryScript.endsWith(`${path.sep}server.ts`) ||
    entryScript.endsWith(`${path.sep}server.js`));

if (isMainServerEntry) {
  startServer().catch((err) => {
    console.error("Erro fatal ao iniciar servidor:", err);
    process.exit(1);
  });
}
