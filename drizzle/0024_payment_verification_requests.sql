CREATE TABLE IF NOT EXISTS payment_verification_requests (
  id UUID PRIMARY KEY,
  job_id UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  payment_id UUID NULL REFERENCES payments(id) ON DELETE SET NULL,
  client_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  worker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submitted_tx_ref TEXT NOT NULL,
  payment_channel TEXT NOT NULL DEFAULT 'chapa',
  receipt_file_url TEXT NOT NULL,
  receipt_file_name TEXT NOT NULL,
  receipt_mime_type TEXT NOT NULL,
  client_note TEXT NULL,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by_admin_id UUID NULL REFERENCES admin_employees(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMP NULL,
  admin_note TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pay_verif_job_status
  ON payment_verification_requests (job_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pay_verif_status_created
  ON payment_verification_requests (status, created_at DESC);
