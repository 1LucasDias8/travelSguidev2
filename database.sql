-- travelSguide Database Schema
-- Last updated: 2026-03-20

-- Table: users
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  email TEXT UNIQUE,
  password TEXT,
  role TEXT, -- 'traveler', 'guide', 'admin'
  pix_key TEXT,
  is_verified INTEGER DEFAULT 0,
  verification_status TEXT DEFAULT 'none',
  verification_docs TEXT,
  provider TEXT DEFAULT 'local',
  avatar TEXT
);

-- Table: tours
CREATE TABLE IF NOT EXISTS tours (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guide_id INTEGER,
  title TEXT,
  description TEXT,
  price REAL,
  location TEXT,
  image_url TEXT,
  available_dates TEXT, -- Comma separated dates YYYY-MM-DD
  FOREIGN KEY(guide_id) REFERENCES users(id)
);

-- Table: bookings
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tour_id INTEGER,
  traveler_id INTEGER,
  status TEXT, -- 'pending', 'paid', 'authorized', 'completed', 'canceled'
  amount REAL,
  fee_amount REAL,
  dependents INTEGER DEFAULT 0,
  tour_date TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(tour_id) REFERENCES tours(id),
  FOREIGN KEY(traveler_id) REFERENCES users(id)
);

-- Table: reviews
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tour_id INTEGER,
  traveler_id INTEGER,
  rating INTEGER,
  comment TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(tour_id) REFERENCES tours(id),
  FOREIGN KEY(traveler_id) REFERENCES users(id)
);

-- Initial Data

-- Admin User (Senha: admin123)
INSERT INTO users (name, email, password, role, pix_key) 
VALUES ('Admin', 'admin@travelsguide.com.br', 'admin123', 'admin', '10907241956');

-- Sample Guide (Senha: guia123)
INSERT INTO users (name, email, password, role, pix_key, is_verified, verification_status) 
VALUES ('João Silva', 'guia@exemplo.com', 'guia123', 'guide', '12345678900', 1, 'verified');

-- Sample Tours
INSERT INTO tours (guide_id, title, description, price, location, available_dates, image_url) 
VALUES (2, 'Tour Histórico no Rio', 'Explore as belezas do centro histórico do Rio de Janeiro com um guia local.', 150.00, 'Rio de Janeiro, RJ', '2026-02-25,2026-02-26,2026-02-27,2026-02-28', 'https://images.unsplash.com/photo-1483729558449-99ef09a8c325?q=80&w=1000&auto=format&fit=crop');

INSERT INTO tours (guide_id, title, description, price, location, available_dates, image_url) 
VALUES (2, 'Trilha da Pedra do Baú', 'Uma aventura incrível nas montanhas de São Bento do Sapucaí.', 220.00, 'São Bento do Sapucaí, SP', '2026-02-25,2026-02-27,2026-03-01', 'https://images.unsplash.com/photo-1580619305218-8423a7ef79b4?q=80&w=1000&auto=format&fit=crop');

INSERT INTO tours (guide_id, title, description, price, location, available_dates, image_url) 
VALUES (2, 'Gastronomia em Salvador', 'Descubra os melhores sabores da culinária baiana no Pelourinho.', 180.00, 'Salvador, BA', '2026-02-26,2026-02-28', 'https://images.unsplash.com/photo-1599408162165-01a2944579bb?q=80&w=1000&auto=format&fit=crop');

INSERT INTO tours (guide_id, title, description, price, location, available_dates, image_url) 
VALUES (2, 'Tour Histórico em Florianópolis', 'Explore as belezas do centro histórico da Ilha da Magia com um guia local.', 150.00, 'Florianópolis, SC', '2026-02-25,2026-02-26,2026-02-27,2026-02-28,2026-03-01,2026-03-02', 'https://images.unsplash.com/photo-1578002573559-689b0bb4343a?q=80&w=1000&auto=format&fit=crop');
