-- Fast2Care Pharmacy, Laboratory & Diagnostics Center — MySQL Schema

CREATE TABLE IF NOT EXISTS staff_users (
  id VARCHAR(64) PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  role VARCHAR(32) NOT NULL,
  permissions_json TEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS staff_notifications (
  id VARCHAR(96) PRIMARY KEY,
  recipient_user_id VARCHAR(64) NOT NULL,
  type VARCHAR(32) NOT NULL,
  title VARCHAR(180) NOT NULL,
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at DATETIME NULL,
  INDEX idx_staff_notification_unread (recipient_user_id, read_at, created_at),
  CONSTRAINT fk_staff_notification_user FOREIGN KEY (recipient_user_id) REFERENCES staff_users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS lab_templates (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(180) NOT NULL,
  category VARCHAR(80) NOT NULL,
  form_type VARCHAR(40) NOT NULL,
  specimen VARCHAR(160) NOT NULL,
  report_title VARCHAR(200) NOT NULL,
  price_ngn INT NOT NULL DEFAULT 0,
  turnaround_time VARCHAR(40) NOT NULL DEFAULT '2HRS',
  fields_json LONGTEXT NOT NULL,
  notes TEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS patients (
  id VARCHAR(64) PRIMARY KEY,
  mrn VARCHAR(40) NOT NULL UNIQUE,
  full_name VARCHAR(160) NOT NULL,
  gender VARCHAR(16) NOT NULL DEFAULT 'male',
  age INT NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  address VARCHAR(200) NOT NULL DEFAULT 'Rijiyar Zaki, Kano',
  referring_hospital VARCHAR(160) NOT NULL DEFAULT 'Walk-In Self Request',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS lab_requests (
  id VARCHAR(64) PRIMARY KEY,
  request_number VARCHAR(40) NOT NULL UNIQUE,
  patient_id VARCHAR(64) NOT NULL,
  template_id VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  payment_method VARCHAR(24) NOT NULL DEFAULT 'cash',
  discount_ngn INT NOT NULL DEFAULT 0,
  clinical_notes TEXT NOT NULL,
  referring_hospital VARCHAR(160) NOT NULL DEFAULT '',
  result_values_json LONGTEXT NOT NULL,
  interpretation TEXT NOT NULL,
  technician_note TEXT NOT NULL,
  critical_alerts_json TEXT NOT NULL,
  recorded_by VARCHAR(160) NOT NULL,
  prepared_by VARCHAR(160) NULL,
  completed_by VARCHAR(160) NULL,
  sample_collected_at DATETIME NULL,
  completed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_lab_req_status (status),
  INDEX idx_lab_req_patient (patient_id),
  CONSTRAINT fk_req_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
  CONSTRAINT fk_req_template FOREIGN KEY (template_id) REFERENCES lab_templates(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS pharmacy_medicines (
  id VARCHAR(64) PRIMARY KEY,
  sku VARCHAR(40) NOT NULL,
  barcode VARCHAR(64) NOT NULL DEFAULT '',
  photo_data_url MEDIUMTEXT NULL,
  name VARCHAR(180) NOT NULL,
  category VARCHAR(80) NOT NULL,
  unit VARCHAR(40) NOT NULL,
  batch_number VARCHAR(64) NOT NULL,
  expiry_date VARCHAR(20) NOT NULL,
  nafdac_no VARCHAR(64) NOT NULL DEFAULT '',
  stock_qty INT NOT NULL DEFAULT 0,
  reorder_level INT NOT NULL DEFAULT 10,
  low_stock_alerted TINYINT(1) NOT NULL DEFAULT 0,
  cost_price_ngn INT NOT NULL DEFAULT 0,
  selling_price_ngn INT NOT NULL DEFAULT 0,
  discount_eligible TINYINT(1) NOT NULL DEFAULT 1,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_med_sku (sku),
  INDEX idx_med_category (category)
);

CREATE TABLE IF NOT EXISTS pharmacy_sales (
  id VARCHAR(64) PRIMARY KEY,
  receipt_no VARCHAR(40) NOT NULL UNIQUE,
  items_json LONGTEXT NOT NULL,
  subtotal_ngn INT NOT NULL,
  discount_ngn INT NOT NULL DEFAULT 0,
  net_total_ngn INT NOT NULL,
  payment_method VARCHAR(24) NOT NULL DEFAULT 'cash',
  customer_name VARCHAR(160) NOT NULL DEFAULT 'Walk-In Customer',
  customer_phone VARCHAR(40) NOT NULL DEFAULT '',
  dispensed_by VARCHAR(160) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sale_created (created_at)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  category VARCHAR(32) NOT NULL,
  severity VARCHAR(16) NOT NULL DEFAULT 'info',
  actor_name VARCHAR(160) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  action VARCHAR(120) NOT NULL,
  summary TEXT NOT NULL,
  amount_ngn INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_created (created_at)
);

CREATE TABLE IF NOT EXISTS pharmacy_shifts (
  id VARCHAR(96) PRIMARY KEY,
  staff_user_id VARCHAR(64) NOT NULL,
  staff_name VARCHAR(160) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_activity_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  break_started_at DATETIME NULL,
  ended_at DATETIME NULL,
  end_reason VARCHAR(24) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pharmacy_shift_staff_status (staff_user_id, status),
  INDEX idx_pharmacy_shift_status_activity (status, last_activity_at),
  CONSTRAINT fk_pharmacy_shift_staff FOREIGN KEY (staff_user_id) REFERENCES staff_users(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS audit_verdicts (
  id VARCHAR(64) PRIMARY KEY,
  target_type VARCHAR(32) NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  target_label VARCHAR(200) NOT NULL,
  status VARCHAR(24) NOT NULL,
  expected_qty INT NULL,
  counted_qty INT NULL,
  variance INT NULL,
  note TEXT NOT NULL,
  auditor_name VARCHAR(160) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_audit_target (target_type, target_id)
);


CREATE TABLE IF NOT EXISTS pharmacy_stock_intakes (
  id VARCHAR(64) PRIMARY KEY,
  grn_number VARCHAR(40) NOT NULL UNIQUE,
  medicine_id VARCHAR(64) NOT NULL,
  sku VARCHAR(40) NOT NULL,
  medicine_name VARCHAR(200) NOT NULL,
  unit VARCHAR(40) NOT NULL DEFAULT 'Pack',
  intake_type VARCHAR(24) NOT NULL DEFAULT 'restock',
  previous_qty INT NOT NULL DEFAULT 0,
  units_added INT NOT NULL,
  new_qty INT NOT NULL,
  date_added VARCHAR(20) NOT NULL,
  batch_number VARCHAR(64) NOT NULL DEFAULT '',
  expiry_date VARCHAR(20) NOT NULL DEFAULT '',
  supplier_name VARCHAR(160) NOT NULL DEFAULT '',
  invoice_ref VARCHAR(80) NOT NULL DEFAULT '',
  unit_cost_ngn INT NOT NULL DEFAULT 0,
  total_cost_ngn INT NOT NULL DEFAULT 0,
  notes TEXT NOT NULL,
  received_by VARCHAR(160) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_intake_med (medicine_id),
  INDEX idx_intake_date (date_added),
  INDEX idx_intake_created (created_at)
);


CREATE TABLE IF NOT EXISTS facility_expenses (
  id VARCHAR(64) PRIMARY KEY,
  voucher_no VARCHAR(40) NOT NULL UNIQUE,
  expense_date VARCHAR(20) NOT NULL,
  category VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  reason TEXT NOT NULL,
  amount_ngn INT NOT NULL,
  payment_method VARCHAR(24) NOT NULL DEFAULT 'cash',
  paid_to VARCHAR(160) NOT NULL DEFAULT '',
  recorded_by VARCHAR(160) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_exp_date (expense_date),
  INDEX idx_exp_created (created_at)
);

CREATE TABLE IF NOT EXISTS facility_supplies (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(200) NOT NULL,
  category VARCHAR(64) NOT NULL,
  department VARCHAR(64) NOT NULL,
  unit VARCHAR(40) NOT NULL DEFAULT 'Pack',
  stock_qty INT NOT NULL DEFAULT 0,
  reorder_level INT NOT NULL DEFAULT 3,
  unit_cost_ngn INT NOT NULL DEFAULT 0,
  last_restocked_at VARCHAR(20) NOT NULL DEFAULT '',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
