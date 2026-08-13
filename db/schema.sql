-- CulturaGo — PostGIS schema
-- Run inside a postgis-enabled Postgres (see docker-compose.yml).

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '🧭',
  bio TEXT DEFAULT '',
  work TEXT DEFAULT '',
  interests TEXT DEFAULT '',
  qr_token TEXT UNIQUE NOT NULL DEFAULT uuid_generate_v4()::text,
  xp INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT 'Novato',
  unlocked_sites INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE sites (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  geom GEOGRAPHY(Point, 4326) NOT NULL,
  radius INTEGER NOT NULL DEFAULT 30,
  beacon_id TEXT,
  story TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 10
);

CREATE TABLE unlocks (
  user_id UUID REFERENCES users(id),
  site_id TEXT REFERENCES sites(id),
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, site_id)
);

CREATE TABLE collectibles (
  id TEXT PRIMARY KEY,
  mission_id TEXT,
  name TEXT NOT NULL,
  ar_model TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 5
);

CREATE TABLE user_collectibles (
  user_id UUID REFERENCES users(id),
  collectible_id TEXT REFERENCES collectibles(id),
  collected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, collectible_id)
);

CREATE TABLE missions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'collect',
  geom GEOGRAPHY(Point, 4326) NOT NULL,
  radius INTEGER NOT NULL DEFAULT 40,
  beacon_id TEXT,
  target INTEGER NOT NULL DEFAULT 3,
  requested_object TEXT NOT NULL DEFAULT '',
  reward_ar_model TEXT NOT NULL DEFAULT 'cup',
  collectible_tag TEXT NOT NULL DEFAULT 'cafe',
  xp_reward INTEGER NOT NULL DEFAULT 50
);

CREATE TABLE user_missions (
  user_id UUID REFERENCES users(id),
  mission_id TEXT REFERENCES missions(id),
  progress INTEGER NOT NULL DEFAULT 0,
  claimed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, mission_id)
);

CREATE TABLE connections (
  user_a UUID REFERENCES users(id),
  user_b UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_a, user_b)
);

-- Ephemeral presence is better in Redis; this table is optional fallback.
CREATE TABLE presence (
  user_id UUID REFERENCES users(id) PRIMARY KEY,
  geom GEOGRAPHY(Point, 4326) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for geospatial queries
CREATE INDEX idx_sites_geom ON sites USING GIST (geom);
CREATE INDEX idx_presence_geom ON presence USING GIST (geom);

-- Nearby sites within radius (meters)
CREATE OR REPLACE FUNCTION nearby_sites(p_lat double precision, p_lng double precision, p_radius integer)
RETURNS TABLE (id TEXT, name TEXT, category TEXT, radius INTEGER, story TEXT, xp INTEGER, distance_m double precision) AS $$
BEGIN
  RETURN QUERY
  SELECT s.id, s.name, s.category, s.radius, s.story, s.xp,
         ST_Distance(s.geom, ST_MakePoint(p_lng, p_lat)::geography) AS distance_m
  FROM sites s
  WHERE ST_DWithin(s.geom, ST_MakePoint(p_lng, p_lat)::geography, p_radius);
END;
$$ LANGUAGE plpgsql;

-- Nearby persons (presence) within radius
CREATE OR REPLACE FUNCTION nearby_persons(p_lat double precision, p_lng double precision, p_radius integer)
RETURNS TABLE (user_id UUID, name TEXT, avatar TEXT, distance_m double precision) AS $$
BEGIN
  RETURN QUERY
  SELECT pr.user_id, u.name, u.avatar,
         ST_Distance(pr.geom, ST_MakePoint(p_lng, p_lat)::geography) AS distance_m
  FROM presence pr
  JOIN users u ON u.id = pr.user_id
  WHERE ST_DWithin(pr.geom, ST_MakePoint(p_lng, p_lat)::geography, p_radius);
END;
$$ LANGUAGE plpgsql;
