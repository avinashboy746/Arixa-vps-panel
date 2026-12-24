-- ARIXA VPS HOSTING - Integrated PostgreSQL Schema (v1.0.0)
-- Run via: bash database/migrate.sh

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  company TEXT DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('admin', 'customer')),
  password_hash TEXT NOT NULL,
  ssh_public_key TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS nodes (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  hostname TEXT NOT NULL,
  ip_address INET NOT NULL,
  location TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'online' CHECK (status IN ('online', 'degraded', 'offline')),
  hypervisor TEXT NOT NULL DEFAULT 'kvm-qemu-libvirt',
  ubuntu_version TEXT NOT NULL,
  kernel_version TEXT NOT NULL,
  kvm_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  nested_virt BOOLEAN NOT NULL DEFAULT FALSE,
  cpu_model TEXT NOT NULL,
  total_cpu_cores INTEGER NOT NULL,
  total_ram_mb INTEGER NOT NULL,
  host_reserved_ram_mb INTEGER NOT NULL DEFAULT 2048,
  panel_reserved_ram_mb INTEGER NOT NULL DEFAULT 1024,
  total_disk_gb INTEGER NOT NULL,
  network_bridge TEXT NOT NULL DEFAULT 'arixa-br0',
  libvirt_pool TEXT NOT NULL DEFAULT 'arixa-pool',
  agent_port INTEGER NOT NULL DEFAULT 9443,
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  ram_mb INTEGER NOT NULL,
  cpu_cores INTEGER NOT NULL,
  disk_gb INTEGER NOT NULL,
  bandwidth_tb NUMERIC(8,2) NOT NULL,
  monthly_price_usd NUMERIC(10,2) NOT NULL,
  description TEXT DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS vps_instances (
  id TEXT PRIMARY KEY,
  hostname TEXT NOT NULL,
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  node_id TEXT NOT NULL REFERENCES nodes(id) ON DELETE RESTRICT,
  plan_id TEXT REFERENCES plans(id) ON DELETE SET NULL,
  ram_mb INTEGER NOT NULL,
  cpu_cores INTEGER NOT NULL,
  disk_gb INTEGER NOT NULL,
  os_template TEXT NOT NULL,
  ip_address INET UNIQUE NOT NULL,
  ssh_port INTEGER NOT NULL DEFAULT 2222,
  network_bridge TEXT NOT NULL DEFAULT 'arixa-br0',
  status TEXT NOT NULL CHECK (status IN ('running', 'stopped', 'suspended', 'provisioning', 'error')),
  libvirt_domain TEXT UNIQUE NOT NULL,
  cloud_init_status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  last_action_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ip_pool (
  id TEXT PRIMARY KEY,
  address INET UNIQUE NOT NULL,
  subnet CIDR NOT NULL,
  gateway INET NOT NULL,
  node_id TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  assigned_vps_id TEXT REFERENCES vps_instances(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'assigned', 'reserved'))
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_number TEXT UNIQUE NOT NULL,
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  plan_id TEXT REFERENCES plans(id) ON DELETE SET NULL,
  vps_id TEXT REFERENCES vps_instances(id) ON DELETE SET NULL,
  amount_usd NUMERIC(10,2) NOT NULL,
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'quarterly', 'annual')),
  status TEXT NOT NULL CHECK (status IN ('paid', 'pending', 'cancelled', 'refunded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount_usd NUMERIC(10,2) NOT NULL,
  method TEXT NOT NULL,
  reference TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('succeeded', 'pending', 'refunded')),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY,
  ticket_number TEXT UNIQUE NOT NULL,
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  category TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ticket_messages (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS error_events (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'error', 'warning')),
  source TEXT NOT NULL,
  message TEXT NOT NULL,
  detail TEXT NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

INSERT INTO schema_migrations (version) VALUES ('2026_12_24_0001_initial')
ON CONFLICT (version) DO NOTHING;

-- Default VPS plans (4GB / 8GB / 16GB)
INSERT INTO plans (id, name, slug, ram_mb, cpu_cores, disk_gb, bandwidth_tb, monthly_price_usd, description)
VALUES
  ('plan_4g', 'ARIXA 4GB', 'arixa-4gb', 4096, 2, 80, 4, 18.00, 'Balanced KVM compute for APIs, bots, and web apps.'),
  ('plan_8g', 'ARIXA 8GB', 'arixa-8gb', 8192, 4, 160, 8, 34.00, 'Recommended for SaaS stacks, Docker hosts, and databases.'),
  ('plan_16g', 'ARIXA 16GB', 'arixa-16gb', 16384, 6, 320, 16, 64.00, 'High-throughput NVMe KVM node for enterprise workloads.')
ON CONFLICT (id) DO NOTHING;
