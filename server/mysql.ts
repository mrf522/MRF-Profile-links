import mysql, { type Pool, type PoolConnection, type RowDataPacket } from 'mysql2/promise';
import type {
  AdminConfigRecord,
  AuditLogRecord,
  BioAvatarShape,
  BioBlockType,
  BioButtonStyle,
  BioEventRecord,
  BioInquiryRecord,
  BioInquiryStatus,
  BioLinkRecord,
  BioProfileRecord,
  BioSocialItem,
  BioThemePreset,
  BioVcardFields,
  CreditPackageRecord,
  CreditTransactionRecord,
  CreditWalletRecord,
  LocaleCode,
  OrderRecord,
  PaymentRecord,
  PaymentWebhookEventRecord,
  PdfDocumentRecord,
  QrCodeRecord,
  QrScanEventRecord,
  RateLimitRecord,
  SalesSettingsRecord,
  SerialActivationRecord,
  SerialBatchRecord,
  SerialNumberRecord,
  SerialOrderRequestRecord,
  StorageProviderRecord,
  StoreState,
  SubscriptionPlanRecord,
  SubscriptionRecord,
  UserPasskeyRecord,
  UserProfileRecord,
  UserRecord,
} from './db.ts';
import { decodeUploadedFilename } from './security.ts';

declare global {
  var _mrfqrMysqlPool: Pool | undefined;
  var _mrfqrMysqlSchemaReady: Promise<void> | undefined;
  var _mrfqrMysqlSchemaFailedUntil: number | undefined;
  var _mrfqrMysqlFilesSchemaReady: Promise<void> | undefined;
  var _mrfqrMysqlFilesSchemaFailedUntil: number | undefined;
  var _mrfqrMysqlHealthCache: { ok: boolean; checkedAt: number; errorCode?: string } | undefined;
}

export function isMySqlConnectionLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { code?: unknown; errno?: unknown; message?: unknown };
  const code = String(anyErr.code || '');
  const errno = Number(anyErr.errno || 0);
  const msg = String(anyErr.message || '');
  return (
    code === 'ER_USER_LIMIT_REACHED' ||
    code === 'ER_CON_COUNT_ERROR' ||
    errno === 1226 ||
    errno === 1040 ||
    /max_connections_per_hour|ER_USER_LIMIT_REACHED|Too many connections|Queue limit reached/i.test(
      msg
    )
  );
}

interface MySqlConnectionSettings {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl?: { rejectUnauthorized: boolean };
}

function readMySqlConfig(): MySqlConnectionSettings | null {
  const urlStr = (process.env.MYSQL_URL || process.env.DATABASE_URL || '').trim();
  if (urlStr && /^mysqls?:\/\//i.test(urlStr)) {
    const parsed = new URL(urlStr);
    const database = parsed.pathname.replace(/^\/+/, '');
    if (parsed.hostname && parsed.username && database) {
      const sslEnabled =
        process.env.MYSQL_SSL === 'true' ||
        process.env.MYSQL_SSL === '1' ||
        parsed.searchParams.get('ssl') === 'true';
      return {
        host: parsed.hostname,
        port: Number(parsed.port) || 3306,
        user: decodeURIComponent(parsed.username),
        password: decodeURIComponent(parsed.password || ''),
        database,
        ...(sslEnabled
          ? { ssl: { rejectUnauthorized: process.env.MYSQL_SSL_REJECT_UNAUTHORIZED !== 'false' } }
          : {}),
      };
    }
  }

  const host = (process.env.MYSQL_HOST || process.env.DB_HOST || '').trim();
  const user = (process.env.MYSQL_USER || process.env.DB_USER || '').trim();
  const password = process.env.MYSQL_PASSWORD ?? process.env.DB_PASSWORD ?? process.env.DB_PASS ?? '';
  const database = (process.env.MYSQL_DATABASE || process.env.DB_NAME || '').trim();
  const port = Number(process.env.MYSQL_PORT || process.env.DB_PORT || 3306) || 3306;
  const sslEnabled = process.env.MYSQL_SSL === 'true' || process.env.MYSQL_SSL === '1';

  if (!host || !user || !database) {
    return null;
  }

  return {
    host,
    port,
    user,
    password,
    database,
    ...(sslEnabled
      ? { ssl: { rejectUnauthorized: process.env.MYSQL_SSL_REJECT_UNAUTHORIZED !== 'false' } }
      : {}),
  };
}

export function isMySqlConfigured(): boolean {
  return readMySqlConfig() !== null;
}

export function getMySqlPool(): Pool {
  if (global._mrfqrMysqlPool) {
    return global._mrfqrMysqlPool;
  }
  const cfg = readMySqlConfig();
  if (!cfg) {
    throw new Error('MySQL connection environment variables are not configured.');
  }
  const pool = mysql.createPool({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    ssl: cfg.ssl,
    waitForConnections: true,
    connectionLimit: 2,
    maxIdle: 2,
    idleTimeout: 300000,
    queueLimit: 100,
    enableKeepAlive: true,
    keepAliveInitialDelay: 30000,
    connectTimeout: 10000,
    charset: 'utf8mb4',
    timezone: 'Z',
    supportBigNumbers: true,
    bigNumberStrings: false,
  });
  (pool as unknown as { on?: (event: string, listener: (err: unknown) => void) => void }).on?.(
    'error',
    (err: unknown) => {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
      console.warn('MySQL pool background error:', code || (err instanceof Error ? err.message : err));
      if (isMySqlConnectionLimitError(err)) {
        global._mrfqrMysqlSchemaFailedUntil = Date.now() + 300000;
      }
      global._mrfqrMysqlHealthCache = undefined;
    }
  );
  global._mrfqrMysqlPool = pool;
  return global._mrfqrMysqlPool;
}

const HEALTH_CACHE_TTL_MS = 30000;

export async function checkMySqlHealth(): Promise<boolean> {
  if (!isMySqlConfigured()) return false;
  const now = Date.now();
  if (global._mrfqrMysqlHealthCache && now - global._mrfqrMysqlHealthCache.checkedAt < HEALTH_CACHE_TTL_MS) {
    return global._mrfqrMysqlHealthCache.ok;
  }
  if (global._mrfqrMysqlSchemaFailedUntil && now < global._mrfqrMysqlSchemaFailedUntil) {
    global._mrfqrMysqlHealthCache = { ok: false, checkedAt: now, errorCode: 'COOLDOWN' };
    return false;
  }
  try {
    const pool = getMySqlPool();
    await pool.query('SELECT 1');
    global._mrfqrMysqlHealthCache = { ok: true, checkedAt: now };
    return true;
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    if (isMySqlConnectionLimitError(err)) {
      global._mrfqrMysqlSchemaFailedUntil = now + 300000;
    }
    global._mrfqrMysqlHealthCache = { ok: false, checkedAt: now, errorCode: code };
    console.warn('MySQL health check unavailable:', code || (err instanceof Error ? err.message : err));
    return false;
  }
}

function toMysqlDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

function fromMysqlDateTime(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString();
  }
  const str = String(val).trim();
  if (!str) return null;
  const normalized = str.includes('T') ? str : `${str.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function fromMysqlDateTimeRequired(val: unknown): string {
  return fromMysqlDateTime(val) || new Date().toISOString();
}

function toBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (typeof val === 'string') return val === '1' || val.toLowerCase() === 'true';
  return Boolean(val);
}

function parseJsonColumn<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  if (typeof val === 'object') {
    return val as T;
  }
  return fallback;
}

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS \`users\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`uuid\` CHAR(36) NOT NULL,
    \`email\` VARCHAR(191) NOT NULL,
    \`password_hash\` VARCHAR(255) NOT NULL,
    \`status\` ENUM('pending_verification', 'active', 'suspended', 'deleted') NOT NULL DEFAULT 'active',
    \`email_verified_at\` DATETIME NULL,
    \`failed_login_attempts\` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    \`locked_until\` DATETIME NULL,
    \`last_login_at\` DATETIME NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_users_uuid\` (\`uuid\`),
    UNIQUE KEY \`uk_users_email\` (\`email\`),
    KEY \`idx_users_status\` (\`status\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`user_profiles\` (
    \`user_id\` BIGINT UNSIGNED NOT NULL,
    \`full_name\` VARCHAR(150) NOT NULL,
    \`company_name\` VARCHAR(150) NULL,
    \`phone\` VARCHAR(30) NULL,
    \`phone_verified_at\` DATETIME NULL DEFAULT NULL,
    \`preferred_locale\` ENUM('ar', 'en') NOT NULL DEFAULT 'ar',
    \`timezone\` VARCHAR(64) NOT NULL DEFAULT 'UTC',
    \`country_code\` CHAR(2) NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`user_id\`),
    CONSTRAINT \`fk_user_profiles_user\`
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
      ON DELETE CASCADE ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`admin_users\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`email\` VARCHAR(191) NOT NULL,
    \`full_name\` VARCHAR(150) NOT NULL,
    \`password_hash\` VARCHAR(255) NOT NULL,
    \`role\` ENUM('super_admin', 'support_admin', 'finance_admin') NOT NULL DEFAULT 'support_admin',
    \`preferred_locale\` ENUM('ar', 'en') NOT NULL DEFAULT 'ar',
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`mfa_secret_encrypted\` VARCHAR(255) NULL,
    \`last_login_at\` DATETIME NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_admin_email\` (\`email\`),
    KEY \`idx_admin_role_active\` (\`role\`, \`is_active\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`audit_logs\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`actor_type\` ENUM('admin', 'user', 'system', 'webhook') NOT NULL,
    \`actor_id\` BIGINT UNSIGNED NULL,
    \`action\` VARCHAR(100) NOT NULL,
    \`target_type\` VARCHAR(60) NULL,
    \`target_id\` BIGINT UNSIGNED NULL,
    \`ip_address_hash\` CHAR(64) NULL,
    \`metadata_json\` JSON NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    KEY \`idx_audit_actor\` (\`actor_type\`, \`actor_id\`),
    KEY \`idx_audit_action\` (\`action\`),
    KEY \`idx_audit_target\` (\`target_type\`, \`target_id\`),
    KEY \`idx_audit_created_at\` (\`created_at\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`rate_limits\` (
    \`bucket_key\` VARCHAR(128) NOT NULL,
    \`attempts\` INT UNSIGNED NOT NULL DEFAULT 0,
    \`window_reset_at\` DATETIME NOT NULL,
    \`blocked_until\` DATETIME NULL,
    PRIMARY KEY (\`bucket_key\`),
    KEY \`idx_rl_reset_at\` (\`window_reset_at\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`subscription_plans\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`code\` VARCHAR(50) NOT NULL,
    \`name_ar\` VARCHAR(120) NOT NULL,
    \`name_en\` VARCHAR(120) NOT NULL,
    \`description_ar\` TEXT NULL,
    \`description_en\` TEXT NULL,
    \`billing_interval\` ENUM('monthly', 'annual', 'custom') NOT NULL DEFAULT 'monthly',
    \`duration_days\` SMALLINT UNSIGNED NOT NULL,
    \`price_cents\` INT UNSIGNED NOT NULL,
    \`currency\` CHAR(3) NOT NULL DEFAULT 'USD',
    \`credits_per_cycle\` INT UNSIGNED NOT NULL,
    \`max_pdf_size_mb\` SMALLINT UNSIGNED NOT NULL DEFAULT 25,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`sort_order\` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_sub_plans_code\` (\`code\`),
    KEY \`idx_sub_plans_active_interval\` (\`is_active\`, \`billing_interval\`, \`sort_order\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`subscriptions\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`user_id\` BIGINT UNSIGNED NOT NULL,
    \`plan_id\` INT UNSIGNED NOT NULL,
    \`status\` ENUM('active', 'expired', 'cancelled', 'revoked') NOT NULL DEFAULT 'active',
    \`source_type\` ENUM('payment', 'serial', 'admin_grant') NOT NULL,
    \`source_reference_id\` BIGINT UNSIGNED NULL,
    \`starts_at\` DATETIME NOT NULL,
    \`ends_at\` DATETIME NOT NULL,
    \`auto_renew\` TINYINT(1) NOT NULL DEFAULT 0,
    \`cancelled_at\` DATETIME NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    KEY \`idx_subs_user_status\` (\`user_id\`, \`status\`),
    KEY \`idx_subs_ends_at\` (\`status\`, \`ends_at\`),
    CONSTRAINT \`fk_subs_user\`
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT \`fk_subs_plan\`
      FOREIGN KEY (\`plan_id\`) REFERENCES \`subscription_plans\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`credit_wallets\` (
    \`user_id\` BIGINT UNSIGNED NOT NULL,
    \`trial_credits_balance\` INT UNSIGNED NOT NULL DEFAULT 0,
    \`subscription_credits_balance\` INT UNSIGNED NOT NULL DEFAULT 0,
    \`purchased_credits_balance\` INT UNSIGNED NOT NULL DEFAULT 0,
    \`lifetime_credits_consumed\` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    \`version\` INT UNSIGNED NOT NULL DEFAULT 1,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`user_id\`),
    CONSTRAINT \`fk_cw_user\`
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
      ON DELETE CASCADE ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`credit_transactions\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`user_id\` BIGINT UNSIGNED NOT NULL,
    \`wallet_bucket\` ENUM('trial', 'subscription', 'purchased') NOT NULL,
    \`transaction_type\` ENUM(
      'trial_grant',
      'subscription_grant',
      'subscription_cycle_reset',
      'package_purchase',
      'serial_grant',
      'pdf_consume',
      'refund',
      'admin_adjustment'
    ) NOT NULL,
    \`amount_delta\` INT NOT NULL,
    \`balance_after\` INT UNSIGNED NOT NULL,
    \`reference_type\` VARCHAR(40) NULL,
    \`reference_id\` BIGINT UNSIGNED NULL,
    \`idempotency_key\` VARCHAR(100) NOT NULL,
    \`note\` VARCHAR(255) NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_ct_idempotency\` (\`idempotency_key\`),
    KEY \`idx_ct_user_created\` (\`user_id\`, \`created_at\`),
    KEY \`idx_ct_type\` (\`transaction_type\`),
    KEY \`idx_ct_ref\` (\`reference_type\`, \`reference_id\`),
    CONSTRAINT \`fk_ct_user\`
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`credit_packages\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`code\` VARCHAR(50) NOT NULL,
    \`name_ar\` VARCHAR(120) NOT NULL,
    \`name_en\` VARCHAR(120) NOT NULL,
    \`credits_amount\` INT UNSIGNED NOT NULL,
    \`price_cents\` INT UNSIGNED NOT NULL,
    \`currency\` CHAR(3) NOT NULL DEFAULT 'USD',
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`sort_order\` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_cp_code\` (\`code\`),
    KEY \`idx_cp_active\` (\`is_active\`, \`sort_order\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`serial_batches\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`batch_code\` VARCHAR(40) NOT NULL,
    \`serial_type\` ENUM('monthly_subscription', 'annual_subscription', 'credit_package', 'promotional', 'custom') NOT NULL,
    \`quantity\` INT UNSIGNED NOT NULL,
    \`label\` VARCHAR(150) NOT NULL,
    \`created_by_admin_id\` BIGINT UNSIGNED NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_sb_batch_code\` (\`batch_code\`),
    CONSTRAINT \`fk_sb_admin\`
      FOREIGN KEY (\`created_by_admin_id\`) REFERENCES \`admin_users\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`serial_numbers\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`batch_id\` BIGINT UNSIGNED NULL,
    \`serial_hash\` CHAR(64) NOT NULL,
    \`masked_hint\` VARCHAR(32) NOT NULL,
    \`serial_type\` ENUM('monthly_subscription', 'annual_subscription', 'credit_package', 'promotional', 'custom') NOT NULL,
    \`target_plan_id\` INT UNSIGNED NULL,
    \`target_package_id\` INT UNSIGNED NULL,
    \`custom_credits\` INT UNSIGNED NULL,
    \`custom_duration_days\` SMALLINT UNSIGNED NULL,
    \`status\` ENUM('unused', 'redeemed', 'revoked', 'expired') NOT NULL DEFAULT 'unused',
    \`expires_at\` DATETIME NULL,
    \`revoked_at\` DATETIME NULL,
    \`revoked_by_admin_id\` BIGINT UNSIGNED NULL,
    \`revocation_reason\` VARCHAR(255) NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_sn_hash\` (\`serial_hash\`),
    KEY \`idx_sn_batch\` (\`batch_id\`),
    KEY \`idx_sn_hint\` (\`masked_hint\`),
    KEY \`idx_sn_status_type\` (\`status\`, \`serial_type\`),
    KEY \`idx_sn_expires_at\` (\`expires_at\`),
    CONSTRAINT \`fk_sn_batch\`
      FOREIGN KEY (\`batch_id\`) REFERENCES \`serial_batches\` (\`id\`)
      ON DELETE SET NULL ON UPDATE RESTRICT,
    CONSTRAINT \`fk_sn_plan\`
      FOREIGN KEY (\`target_plan_id\`) REFERENCES \`subscription_plans\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT \`fk_sn_package\`
      FOREIGN KEY (\`target_package_id\`) REFERENCES \`credit_packages\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT \`fk_sn_revoked_admin\`
      FOREIGN KEY (\`revoked_by_admin_id\`) REFERENCES \`admin_users\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`serial_activations\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`serial_id\` BIGINT UNSIGNED NOT NULL,
    \`user_id\` BIGINT UNSIGNED NOT NULL,
    \`granted_subscription_id\` BIGINT UNSIGNED NULL,
    \`granted_credits\` INT UNSIGNED NOT NULL DEFAULT 0,
    \`ip_address_hash\` CHAR(64) NULL,
    \`user_agent\` VARCHAR(255) NULL,
    \`activated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_sa_serial_id\` (\`serial_id\`),
    KEY \`idx_sa_user\` (\`user_id\`),
    KEY \`idx_sa_activated_at\` (\`activated_at\`),
    CONSTRAINT \`fk_sa_serial\`
      FOREIGN KEY (\`serial_id\`) REFERENCES \`serial_numbers\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT \`fk_sa_user\`
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT \`fk_sa_subscription\`
      FOREIGN KEY (\`granted_subscription_id\`) REFERENCES \`subscriptions\` (\`id\`)
      ON DELETE SET NULL ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`serial_order_requests\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`order_code\` VARCHAR(40) NOT NULL,
    \`user_id\` BIGINT UNSIGNED NOT NULL,
    \`item_type\` ENUM('plan', 'credit_package') NOT NULL,
    \`item_id\` INT UNSIGNED NOT NULL,
    \`item_code\` VARCHAR(50) NOT NULL,
    \`item_title_ar\` VARCHAR(150) NOT NULL,
    \`item_title_en\` VARCHAR(150) NOT NULL,
    \`amount_cents\` INT UNSIGNED NOT NULL DEFAULT 0,
    \`currency\` CHAR(3) NOT NULL DEFAULT 'USD',
    \`note\` VARCHAR(300) NOT NULL DEFAULT '',
    \`status\` ENUM('pending', 'fulfilled', 'cancelled') NOT NULL DEFAULT 'pending',
    \`fulfillment_mode\` ENUM('issue_code', 'activate_directly') NULL,
    \`issued_serial_id\` BIGINT UNSIGNED NULL,
    \`issued_serial_hint\` VARCHAR(40) NULL,
    \`admin_note\` VARCHAR(255) NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_sor_code\` (\`order_code\`),
    KEY \`idx_sor_user_created\` (\`user_id\`, \`created_at\`),
    KEY \`idx_sor_status\` (\`status\`),
    CONSTRAINT \`fk_sor_user\`
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
      ON DELETE CASCADE ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`orders\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`order_number\` VARCHAR(40) NOT NULL,
    \`user_id\` BIGINT UNSIGNED NOT NULL,
    \`order_type\` ENUM('subscription', 'credit_package') NOT NULL,
    \`plan_id\` INT UNSIGNED NULL,
    \`credit_package_id\` INT UNSIGNED NULL,
    \`amount_cents\` INT UNSIGNED NOT NULL,
    \`currency\` CHAR(3) NOT NULL DEFAULT 'USD',
    \`status\` ENUM('pending', 'paid', 'failed', 'cancelled', 'refunded') NOT NULL DEFAULT 'pending',
    \`fulfilled_at\` DATETIME NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_orders_number\` (\`order_number\`),
    KEY \`idx_orders_user_status\` (\`user_id\`, \`status\`),
    CONSTRAINT \`fk_orders_user\`
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT \`fk_orders_plan\`
      FOREIGN KEY (\`plan_id\`) REFERENCES \`subscription_plans\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT \`fk_orders_package\`
      FOREIGN KEY (\`credit_package_id\`) REFERENCES \`credit_packages\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`payments\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`order_id\` BIGINT UNSIGNED NOT NULL,
    \`user_id\` BIGINT UNSIGNED NOT NULL,
    \`provider\` VARCHAR(40) NOT NULL,
    \`provider_transaction_id\` VARCHAR(191) NULL,
    \`amount_cents\` INT UNSIGNED NOT NULL,
    \`currency\` CHAR(3) NOT NULL DEFAULT 'USD',
    \`status\` ENUM('initiated', 'succeeded', 'failed', 'refunded') NOT NULL DEFAULT 'initiated',
    \`paid_at\` DATETIME NULL,
    \`raw_summary_json\` JSON NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_payments_provider_tx\` (\`provider\`, \`provider_transaction_id\`),
    KEY \`idx_payments_order\` (\`order_id\`),
    KEY \`idx_payments_user\` (\`user_id\`),
    KEY \`idx_payments_status\` (\`status\`),
    CONSTRAINT \`fk_payments_order\`
      FOREIGN KEY (\`order_id\`) REFERENCES \`orders\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT \`fk_payments_user\`
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`payment_webhook_events\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`provider\` VARCHAR(40) NOT NULL,
    \`provider_event_id\` VARCHAR(191) NOT NULL,
    \`event_type\` VARCHAR(100) NOT NULL,
    \`processing_status\` ENUM('received', 'processed', 'ignored', 'failed') NOT NULL DEFAULT 'received',
    \`payload_hash\` CHAR(64) NOT NULL DEFAULT '',
    \`processed_at\` DATETIME NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_pwe_provider_event\` (\`provider\`, \`provider_event_id\`),
    KEY \`idx_pwe_status\` (\`processing_status\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`storage_providers\` (
    \`id\` SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`code\` VARCHAR(50) NOT NULL,
    \`driver\` ENUM('local', 's3') NOT NULL,
    \`display_name\` VARCHAR(120) NOT NULL,
    \`config_reference\` VARCHAR(120) NOT NULL DEFAULT 'default',
    \`is_active_for_writes\` TINYINT(1) NOT NULL DEFAULT 0,
    \`is_readable\` TINYINT(1) NOT NULL DEFAULT 1,
    \`used_bytes\` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    \`quota_bytes\` BIGINT UNSIGNED NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_sp_code\` (\`code\`),
    KEY \`idx_sp_write\` (\`is_active_for_writes\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`pdf_documents\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`user_id\` BIGINT UNSIGNED NOT NULL,
    \`document_token\` VARCHAR(32) NOT NULL,
    \`title\` VARCHAR(191) NOT NULL,
    \`original_filename\` VARCHAR(255) NOT NULL,
    \`storage_provider_id\` SMALLINT UNSIGNED NOT NULL,
    \`storage_key\` VARCHAR(255) NOT NULL,
    \`mime_type\` VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
    \`file_size_bytes\` BIGINT UNSIGNED NOT NULL,
    \`sha256_hash\` CHAR(64) NOT NULL,
    \`version_number\` INT UNSIGNED NOT NULL DEFAULT 1,
    \`is_password_protected\` TINYINT(1) NOT NULL DEFAULT 0,
    \`access_password_hash\` VARCHAR(255) NULL,
    \`status\` ENUM('active', 'disabled_by_user', 'disabled_by_admin', 'deleted') NOT NULL DEFAULT 'active',
    \`credit_transaction_id\` BIGINT UNSIGNED NULL,
    \`replaced_at\` DATETIME NULL,
    \`deleted_at\` DATETIME NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_pdf_token\` (\`document_token\`),
    UNIQUE KEY \`uk_pdf_storage_key\` (\`storage_key\`),
    KEY \`idx_pdf_user_status\` (\`user_id\`, \`status\`),
    KEY \`idx_pdf_status\` (\`status\`),
    KEY \`idx_pdf_provider\` (\`storage_provider_id\`),
    KEY \`idx_pdf_sha256\` (\`sha256_hash\`),
    KEY \`idx_pdf_created_at\` (\`created_at\`),
    CONSTRAINT \`fk_pdf_user\`
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT \`fk_pdf_storage_provider\`
      FOREIGN KEY (\`storage_provider_id\`) REFERENCES \`storage_providers\` (\`id\`)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT \`fk_pdf_credit_tx\`
      FOREIGN KEY (\`credit_transaction_id\`) REFERENCES \`credit_transactions\` (\`id\`)
      ON DELETE SET NULL ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`qr_codes\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`pdf_document_id\` BIGINT UNSIGNED NOT NULL,
    \`target_url\` VARCHAR(512) NOT NULL,
    \`foreground_hex\` CHAR(7) NOT NULL DEFAULT '#000000',
    \`background_hex\` CHAR(7) NOT NULL DEFAULT '#FFFFFF',
    \`error_correction\` ENUM('L', 'M', 'Q', 'H') NOT NULL DEFAULT 'M',
    \`total_scans\` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    \`last_scanned_at\` DATETIME NULL,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_qr_pdf_id\` (\`pdf_document_id\`),
    KEY \`idx_qr_active\` (\`is_active\`),
    CONSTRAINT \`fk_qr_pdf_document\`
      FOREIGN KEY (\`pdf_document_id\`) REFERENCES \`pdf_documents\` (\`id\`)
      ON DELETE CASCADE ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`qr_scan_events\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`qr_code_id\` BIGINT UNSIGNED NOT NULL,
    \`pdf_document_id\` BIGINT UNSIGNED NOT NULL,
    \`visitor_ip_hash\` CHAR(64) NOT NULL,
    \`device_type\` ENUM('mobile', 'tablet', 'desktop', 'bot', 'unknown') NOT NULL DEFAULT 'unknown',
    \`os_family\` VARCHAR(50) NULL,
    \`browser_family\` VARCHAR(50) NULL,
    \`referer_host\` VARCHAR(191) NULL,
    \`country_code\` CHAR(2) NULL,
    \`scanned_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    KEY \`idx_qse_qr_scanned\` (\`qr_code_id\`, \`scanned_at\`),
    KEY \`idx_qse_pdf_scanned\` (\`pdf_document_id\`, \`scanned_at\`),
    KEY \`idx_qse_qr_visitor\` (\`qr_code_id\`, \`visitor_ip_hash\`),
    KEY \`idx_qse_scanned_at\` (\`scanned_at\`),
    CONSTRAINT \`fk_qse_qr_code\`
      FOREIGN KEY (\`qr_code_id\`) REFERENCES \`qr_codes\` (\`id\`)
      ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT \`fk_qse_pdf_document\`
      FOREIGN KEY (\`pdf_document_id\`) REFERENCES \`pdf_documents\` (\`id\`)
      ON DELETE CASCADE ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`app_settings\` (
    \`setting_key\` VARCHAR(64) NOT NULL,
    \`setting_value_json\` JSON NOT NULL,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`setting_key\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`bio_profiles\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`user_id\` BIGINT UNSIGNED NOT NULL,
    \`handle\` VARCHAR(40) NOT NULL,
    \`display_name\` VARCHAR(150) NOT NULL,
    \`headline\` VARCHAR(220) NOT NULL DEFAULT '',
    \`bio_text\` TEXT NULL,
    \`avatar_url\` VARCHAR(512) NULL,
    \`avatar_shape\` ENUM('circle', 'square', 'banner') NOT NULL DEFAULT 'circle',
    \`avatar_size\` SMALLINT UNSIGNED NOT NULL DEFAULT 96,
    \`theme_preset\` VARCHAR(32) NOT NULL DEFAULT 'dark_espresso',
    \`button_style\` ENUM('sharp', 'soft', 'pill') NOT NULL DEFAULT 'soft',
    \`button_design\` VARCHAR(24) NOT NULL DEFAULT 'glass',
    \`card_shadow\` VARCHAR(24) NOT NULL DEFAULT 'soft',
    \`background_effect\` VARCHAR(24) NOT NULL DEFAULT 'none',
    \`custom_accent_hex\` VARCHAR(7) NULL DEFAULT NULL,
    \`qr_foreground_hex\` CHAR(7) NOT NULL DEFAULT '#0F172A',
    \`qr_background_hex\` CHAR(7) NOT NULL DEFAULT '#FFFFFF',
    \`qr_error_correction\` ENUM('L', 'M', 'Q', 'H') NOT NULL DEFAULT 'M',
    \`social_links_json\` JSON NULL,
    \`vcard_fields_json\` JSON NULL,
    \`is_published\` TINYINT(1) NOT NULL DEFAULT 1,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_bp_user\` (\`user_id\`),
    UNIQUE KEY \`uk_bp_handle\` (\`handle\`),
    CONSTRAINT \`fk_bp_user\`
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
      ON DELETE CASCADE ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`bio_links\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`bio_profile_id\` BIGINT UNSIGNED NOT NULL,
    \`block_type\` ENUM('link', 'header', 'video_embed', 'audio_embed', 'pdf_document', 'inquiry_form', 'qr_code') NOT NULL DEFAULT 'link',
    \`icon_key\` VARCHAR(40) NULL DEFAULT NULL,
    \`title\` VARCHAR(191) NOT NULL,
    \`subtitle\` VARCHAR(255) NOT NULL DEFAULT '',
    \`url\` VARCHAR(1024) NOT NULL DEFAULT '',
    \`linked_pdf_id\` BIGINT UNSIGNED NULL,
    \`is_highlighted\` TINYINT(1) NOT NULL DEFAULT 0,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`starts_at\` DATETIME NULL,
    \`ends_at\` DATETIME NULL,
    \`sort_order\` INT NOT NULL DEFAULT 0,
    \`click_count\` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    KEY \`idx_bl_profile_sort\` (\`bio_profile_id\`, \`sort_order\`),
    CONSTRAINT \`fk_bl_profile\`
      FOREIGN KEY (\`bio_profile_id\`) REFERENCES \`bio_profiles\` (\`id\`)
      ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT \`fk_bl_pdf\`
      FOREIGN KEY (\`linked_pdf_id\`) REFERENCES \`pdf_documents\` (\`id\`)
      ON DELETE SET NULL ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`bio_events\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`bio_profile_id\` BIGINT UNSIGNED NOT NULL,
    \`bio_link_id\` BIGINT UNSIGNED NULL,
    \`event_type\` ENUM('view', 'qr_scan', 'link_click', 'vcard_download') NOT NULL,
    \`visitor_ip_hash\` CHAR(64) NOT NULL,
    \`device_type\` ENUM('mobile', 'tablet', 'desktop', 'bot', 'unknown') NOT NULL DEFAULT 'unknown',
    \`os_family\` VARCHAR(50) NULL,
    \`browser_family\` VARCHAR(50) NULL,
    \`referer_host\` VARCHAR(191) NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    KEY \`idx_be_profile_created\` (\`bio_profile_id\`, \`created_at\`),
    KEY \`idx_be_link\` (\`bio_link_id\`),
    CONSTRAINT \`fk_be_profile\`
      FOREIGN KEY (\`bio_profile_id\`) REFERENCES \`bio_profiles\` (\`id\`)
      ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT \`fk_be_link\`
      FOREIGN KEY (\`bio_link_id\`) REFERENCES \`bio_links\` (\`id\`)
      ON DELETE SET NULL ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`bio_inquiries\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`bio_profile_id\` BIGINT UNSIGNED NOT NULL,
    \`bio_link_id\` BIGINT UNSIGNED NULL,
    \`sender_name\` VARCHAR(120) NOT NULL,
    \`sender_contact\` VARCHAR(160) NOT NULL,
    \`message\` TEXT NOT NULL,
    \`status\` ENUM('new', 'handled') NOT NULL DEFAULT 'new',
    \`visitor_ip_hash\` CHAR(64) NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    KEY \`idx_bi_profile_created\` (\`bio_profile_id\`, \`created_at\`),
    KEY \`idx_bi_link\` (\`bio_link_id\`),
    CONSTRAINT \`fk_bi_profile\`
      FOREIGN KEY (\`bio_profile_id\`) REFERENCES \`bio_profiles\` (\`id\`)
      ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT \`fk_bi_link\`
      FOREIGN KEY (\`bio_link_id\`) REFERENCES \`bio_links\` (\`id\`)
      ON DELETE SET NULL ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`user_passkeys\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`user_id\` BIGINT UNSIGNED NOT NULL,
    \`credential_id\` VARCHAR(512) NOT NULL,
    \`public_key\` TEXT NOT NULL,
    \`counter\` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    \`device_type\` ENUM('singleDevice', 'multiDevice') NOT NULL DEFAULT 'multiDevice',
    \`backed_up\` TINYINT(1) NOT NULL DEFAULT 0,
    \`transports_json\` TEXT NOT NULL,
    \`label\` VARCHAR(120) NOT NULL DEFAULT 'Passkey',
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`last_used_at\` DATETIME NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uq_user_passkeys_cred\` (\`credential_id\`(255)),
    KEY \`idx_user_passkeys_user\` (\`user_id\`),
    CONSTRAINT \`fk_up_user\`
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
      ON DELETE CASCADE ON UPDATE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`stored_files\` (
    \`storage_key\` VARCHAR(255) NOT NULL,
    \`mime_type\` VARCHAR(120) NOT NULL DEFAULT 'application/octet-stream',
    \`size_bytes\` BIGINT UNSIGNED NOT NULL,
    \`sha256_hash\` CHAR(64) NOT NULL,
    \`chunk_count\` INT UNSIGNED NOT NULL DEFAULT 1,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`storage_key\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`stored_file_chunks\` (
    \`storage_key\` VARCHAR(255) NOT NULL,
    \`chunk_index\` INT UNSIGNED NOT NULL,
    \`chunk_data\` MEDIUMBLOB NOT NULL,
    PRIMARY KEY (\`storage_key\`, \`chunk_index\`),
    CONSTRAINT \`fk_sfc_file\`
      FOREIGN KEY (\`storage_key\`) REFERENCES \`stored_files\` (\`storage_key\`)
      ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export async function ensureMySqlSchema(defaults: StoreState): Promise<void> {
  if (global._mrfqrMysqlSchemaReady) {
    return global._mrfqrMysqlSchemaReady;
  }
  const now = Date.now();
  if (global._mrfqrMysqlSchemaFailedUntil && now < global._mrfqrMysqlSchemaFailedUntil) {
    const waitSec = Math.ceil((global._mrfqrMysqlSchemaFailedUntil - now) / 1000);
    const err = new Error(`Database connection limit reached (ER_USER_LIMIT_REACHED). Retrying in ${waitSec}s.`) as Error & { code?: string };
    err.code = 'ER_USER_LIMIT_REACHED';
    throw err;
  }

  global._mrfqrMysqlSchemaReady = (async () => {
    let conn: PoolConnection | null = null;
    try {
      const pool = getMySqlPool();
      conn = await pool.getConnection();
      for (const ddl of SCHEMA_STATEMENTS) {
        await conn.query(ddl);
      }

      // Safe idempotent column migrations for pre-existing databases
      const [themeColRows] = await conn.query<RowDataPacket[]>(
        `SELECT DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bio_profiles' AND COLUMN_NAME = 'theme_preset'`
      );
      if (String(themeColRows[0]?.DATA_TYPE || '').toLowerCase() === 'enum') {
        await conn.query(
          `ALTER TABLE bio_profiles MODIFY COLUMN theme_preset VARCHAR(32) NOT NULL DEFAULT 'dark_espresso'`
        );
      }

      const [iconColRows] = await conn.query<RowDataPacket[]>(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bio_links' AND COLUMN_NAME = 'icon_key'`
      );
      if (iconColRows.length === 0) {
        await conn.query(
          `ALTER TABLE bio_links ADD COLUMN icon_key VARCHAR(40) NULL DEFAULT NULL AFTER block_type`
        );
      }

      // Ensure bio_profiles.avatar_shape & avatar_size exist for upgrades on pre-existing schemas
      const [bpAvatarCols] = await conn.query<RowDataPacket[]>(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bio_profiles'
           AND COLUMN_NAME IN ('avatar_shape', 'avatar_size')`
      );
      const bpColNames = new Set(bpAvatarCols.map((c) => String(c.COLUMN_NAME)));
      if (!bpColNames.has('avatar_shape')) {
        await conn.query(
          `ALTER TABLE bio_profiles ADD COLUMN avatar_shape ENUM('circle', 'square', 'banner') NOT NULL DEFAULT 'circle' AFTER avatar_url`
        );
      }
      if (!bpColNames.has('avatar_size')) {
        await conn.query(
          `ALTER TABLE bio_profiles ADD COLUMN avatar_size SMALLINT UNSIGNED NOT NULL DEFAULT 96 AFTER avatar_shape`
        );
      }

      // Ensure bio_profiles appearance columns (card_shadow, background_effect, custom_accent_hex) exist
      const [bpAppearanceCols] = await conn.query<RowDataPacket[]>(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bio_profiles'
           AND COLUMN_NAME IN ('button_design', 'card_shadow', 'background_effect', 'custom_accent_hex')`
      );
      const bpAppearanceNames = new Set(bpAppearanceCols.map((c) => String(c.COLUMN_NAME)));
      if (!bpAppearanceNames.has('button_design')) {
        await conn.query(
          `ALTER TABLE bio_profiles ADD COLUMN button_design VARCHAR(24) NOT NULL DEFAULT 'glass' AFTER button_style`
        );
      }
      if (!bpAppearanceNames.has('card_shadow')) {
        await conn.query(
          `ALTER TABLE bio_profiles ADD COLUMN card_shadow VARCHAR(24) NOT NULL DEFAULT 'soft' AFTER button_style`
        );
      }
      if (!bpAppearanceNames.has('background_effect')) {
        await conn.query(
          `ALTER TABLE bio_profiles ADD COLUMN background_effect VARCHAR(24) NOT NULL DEFAULT 'none' AFTER card_shadow`
        );
      }
      if (!bpAppearanceNames.has('custom_accent_hex')) {
        await conn.query(
          `ALTER TABLE bio_profiles ADD COLUMN custom_accent_hex VARCHAR(7) NULL DEFAULT NULL AFTER background_effect`
        );
      }

      // Ensure bio_links.block_type ENUM includes 'inquiry_form' and 'qr_code'
      const [blockTypeRows] = await conn.query<RowDataPacket[]>(
        `SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bio_links' AND COLUMN_NAME = 'block_type'`
      );
      const blockTypeDef = String(blockTypeRows[0]?.COLUMN_TYPE || '').toLowerCase();
      if (blockTypeDef && (!blockTypeDef.includes("'inquiry_form'") || !blockTypeDef.includes("'qr_code'"))) {
        await conn.query(
          `ALTER TABLE bio_links MODIFY COLUMN block_type ENUM('link', 'header', 'video_embed', 'audio_embed', 'pdf_document', 'inquiry_form', 'qr_code') NOT NULL DEFAULT 'link'`
        );
      }

      // Ensure user_profiles.phone_verified_at exists on pre-existing schemas
      const [phoneVerifiedCols] = await conn.query<RowDataPacket[]>(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_profiles' AND COLUMN_NAME = 'phone_verified_at'`
      );
      if (phoneVerifiedCols.length === 0) {
        await conn.query(
          `ALTER TABLE user_profiles ADD COLUMN phone_verified_at DATETIME NULL DEFAULT NULL AFTER phone`
        );
      }

      // Ensure a default admin_users row exists so FK constraints on serial_batches/serial_numbers always resolve
      await conn.query(
        `INSERT IGNORE INTO admin_users (id, email, full_name, password_hash, role, preferred_locale, is_active)
         VALUES (1, 'admin@mrf-qr.local', 'System Admin', 'env-passcode', 'super_admin', 'ar', 1)`
      );

      // Seed default plans only when table is empty
      const [planCountRows] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM subscription_plans');
      if (Number(planCountRows[0]?.cnt || 0) === 0) {
        for (const p of defaults.subscriptionPlans) {
          await conn.query(
            `INSERT INTO subscription_plans
             (id, code, name_ar, name_en, description_ar, description_en, billing_interval, duration_days, price_cents, currency, credits_per_cycle, max_pdf_size_mb, is_active, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              p.id,
              p.code,
              p.nameAr,
              p.nameEn,
              p.descriptionAr,
              p.descriptionEn,
              p.billingInterval,
              p.durationDays,
              p.priceCents,
              p.currency,
              p.creditsPerCycle,
              p.maxPdfSizeMb,
              p.isActive ? 1 : 0,
              p.sortOrder,
            ]
          );
        }
      }

      // Seed default credit packages only when table is empty
      const [pkgCountRows] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM credit_packages');
      if (Number(pkgCountRows[0]?.cnt || 0) === 0) {
        for (const pkg of defaults.creditPackages) {
          await conn.query(
            `INSERT INTO credit_packages
             (id, code, name_ar, name_en, credits_amount, price_cents, currency, is_active, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              pkg.id,
              pkg.code,
              pkg.nameAr,
              pkg.nameEn,
              pkg.creditsAmount,
              pkg.priceCents,
              pkg.currency,
              pkg.isActive ? 1 : 0,
              pkg.sortOrder,
            ]
          );
        }
      }

      // Seed default storage providers only when table is empty
      const [spCountRows] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM storage_providers');
      if (Number(spCountRows[0]?.cnt || 0) === 0) {
        for (const sp of defaults.storageProviders) {
          await conn.query(
            `INSERT INTO storage_providers
             (id, code, driver, display_name, config_reference, is_active_for_writes, is_readable, used_bytes, quota_bytes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              sp.id,
              sp.code,
              sp.driver,
              sp.displayName,
              sp.code,
              sp.isActiveForWrites ? 1 : 0,
              sp.isReadable ? 1 : 0,
              sp.usedBytes,
              sp.quotaBytes,
            ]
          );
        }
      }

      await conn.query(
        `INSERT IGNORE INTO app_settings (setting_key, setting_value_json) VALUES (?, ?)`,
        ['admin_config', JSON.stringify(defaults.adminConfig)]
      );
      await conn.query(
        `INSERT IGNORE INTO app_settings (setting_key, setting_value_json) VALUES (?, ?)`,
        ['sales_settings', JSON.stringify(defaults.salesSettings)]
      );
      global._mrfqrMysqlSchemaFailedUntil = undefined;
    } catch (err) {
      global._mrfqrMysqlSchemaReady = undefined;
      const limitHit = isMySqlConnectionLimitError(err);
      global._mrfqrMysqlSchemaFailedUntil = Date.now() + (limitHit ? 300000 : 20000);
      if (limitHit) {
        console.warn('MySQL hourly connection limit reached (ER_USER_LIMIT_REACHED). Pausing retries for 5m.');
        throw err;
      }
      console.error('Failed to initialize MySQL schema:', err);
      const msg = err instanceof Error ? err.message : 'Database initialization failed.';
      throw new Error(`Database initialization failed: ${msg}`);
    } finally {
      if (conn) conn.release();
    }
  })();

  return global._mrfqrMysqlSchemaReady;
}

function maxId(rows: { id: number }[]): number {
  let max = 0;
  for (const r of rows) {
    if (r.id > max) max = r.id;
  }
  return max;
}

export async function loadStateFromMySql(conn: PoolConnection | Pool, defaults: StoreState): Promise<StoreState> {
  const [
    [settingRows],
    [userRows],
    [profileRows],
    [planRows],
    [subRows],
    [walletRows],
    [txRows],
    [pkgRows],
    [batchRows],
    [serialRows],
    [activationRows],
    [orderReqRows],
    [orderRows],
    [paymentRows],
    [webhookRows],
    [providerRows],
    [pdfRows],
    [qrRows],
    [scanRows],
    [bioProfileRows],
    [bioLinkRows],
    [bioEventRows],
    [bioInquiryRows],
    [userPasskeyRows],
    [auditRows],
    [rateRows],
  ] = await Promise.all([
    conn.query<RowDataPacket[]>('SELECT setting_key, setting_value_json FROM app_settings'),
    conn.query<RowDataPacket[]>('SELECT * FROM users ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM user_profiles ORDER BY user_id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM subscription_plans ORDER BY sort_order ASC, id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM subscriptions ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM credit_wallets ORDER BY user_id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM credit_transactions ORDER BY id DESC'),
    conn.query<RowDataPacket[]>('SELECT * FROM credit_packages ORDER BY sort_order ASC, id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM serial_batches ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM serial_numbers ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM serial_activations ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM serial_order_requests ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM orders ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM payments ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM payment_webhook_events ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM storage_providers ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM pdf_documents ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM qr_codes ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM qr_scan_events ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM bio_profiles ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM bio_links ORDER BY sort_order ASC, id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM bio_events ORDER BY id ASC'),
    conn.query<RowDataPacket[]>('SELECT * FROM bio_inquiries ORDER BY id DESC'),
    conn.query<RowDataPacket[]>('SELECT * FROM user_passkeys ORDER BY id DESC'),
    conn.query<RowDataPacket[]>('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 500'),
    conn.query<RowDataPacket[]>('SELECT * FROM rate_limits'),
  ]);

  let adminConfig: AdminConfigRecord = { ...defaults.adminConfig };
  let salesSettings: SalesSettingsRecord = { ...defaults.salesSettings };
  for (const row of settingRows) {
    if (row.setting_key === 'admin_config') {
      adminConfig = {
        ...defaults.adminConfig,
        ...parseJsonColumn<Partial<AdminConfigRecord>>(row.setting_value_json, {}),
      };
    } else if (row.setting_key === 'sales_settings') {
      salesSettings = {
        ...defaults.salesSettings,
        ...parseJsonColumn<Partial<SalesSettingsRecord>>(row.setting_value_json, {}),
      };
    }
  }

  const users: UserRecord[] = userRows.map((r) => ({
    id: Number(r.id),
    uuid: String(r.uuid),
    email: String(r.email),
    passwordHash: String(r.password_hash),
    status: r.status === 'suspended' ? 'suspended' : 'active',
    failedLoginAttempts: Number(r.failed_login_attempts || 0),
    lockedUntil: fromMysqlDateTime(r.locked_until),
    lastLoginAt: fromMysqlDateTime(r.last_login_at),
    createdAt: fromMysqlDateTimeRequired(r.created_at),
  }));

  const userProfiles: UserProfileRecord[] = profileRows.map((r) => ({
    userId: Number(r.user_id),
    fullName: String(r.full_name),
    phoneNumber: r.phone ? String(r.phone) : null,
    phoneVerifiedAt: fromMysqlDateTime(r.phone_verified_at),
    companyName: r.company_name ? String(r.company_name) : null,
    preferredLocale: (r.preferred_locale === 'en' ? 'en' : 'ar') as LocaleCode,
    timezone: String(r.timezone || 'UTC'),
    updatedAt: fromMysqlDateTimeRequired(r.updated_at),
  }));

  const subscriptionPlans: SubscriptionPlanRecord[] = planRows.map((r) => ({
    id: Number(r.id),
    code: String(r.code),
    nameAr: String(r.name_ar),
    nameEn: String(r.name_en),
    descriptionAr: String(r.description_ar || ''),
    descriptionEn: String(r.description_en || ''),
    billingInterval: (
      r.billing_interval === 'annual' || r.billing_interval === 'custom'
        ? r.billing_interval
        : 'monthly'
    ) as SubscriptionPlanRecord['billingInterval'],
    durationDays: Number(r.duration_days),
    priceCents: Number(r.price_cents),
    currency: String(r.currency || 'USD'),
    creditsPerCycle: Number(r.credits_per_cycle),
    maxPdfSizeMb: Number(r.max_pdf_size_mb),
    isActive: toBool(r.is_active),
    sortOrder: Number(r.sort_order),
  }));

  const subscriptions: SubscriptionRecord[] = subRows.map((r) => ({
    id: Number(r.id),
    userId: Number(r.user_id),
    planId: Number(r.plan_id),
    status: r.status as SubscriptionRecord['status'],
    sourceType: r.source_type as SubscriptionRecord['sourceType'],
    sourceReferenceId: r.source_reference_id !== null ? Number(r.source_reference_id) : null,
    startsAt: fromMysqlDateTimeRequired(r.starts_at),
    endsAt: fromMysqlDateTimeRequired(r.ends_at),
    autoRenew: toBool(r.auto_renew),
    createdAt: fromMysqlDateTimeRequired(r.created_at),
  }));

  const creditWallets: CreditWalletRecord[] = walletRows.map((r) => ({
    userId: Number(r.user_id),
    trialCreditsBalance: Number(r.trial_credits_balance),
    subscriptionCreditsBalance: Number(r.subscription_credits_balance),
    purchasedCreditsBalance: Number(r.purchased_credits_balance),
    lifetimeCreditsConsumed: Number(r.lifetime_credits_consumed),
    version: Number(r.version),
    updatedAt: fromMysqlDateTimeRequired(r.updated_at),
  }));

  const creditTransactions: CreditTransactionRecord[] = txRows.map((r) => ({
    id: Number(r.id),
    userId: Number(r.user_id),
    walletBucket: r.wallet_bucket as CreditTransactionRecord['walletBucket'],
    transactionType: r.transaction_type as CreditTransactionRecord['transactionType'],
    amountDelta: Number(r.amount_delta),
    balanceAfter: Number(r.balance_after),
    referenceType: r.reference_type ? String(r.reference_type) : null,
    referenceId: r.reference_id !== null ? Number(r.reference_id) : null,
    idempotencyKey: String(r.idempotency_key),
    note: r.note ? String(r.note) : null,
    createdAt: fromMysqlDateTimeRequired(r.created_at),
  }));

  const creditPackages: CreditPackageRecord[] = pkgRows.map((r) => ({
    id: Number(r.id),
    code: String(r.code),
    nameAr: String(r.name_ar),
    nameEn: String(r.name_en),
    creditsAmount: Number(r.credits_amount),
    priceCents: Number(r.price_cents),
    currency: String(r.currency || 'USD'),
    isActive: toBool(r.is_active),
    sortOrder: Number(r.sort_order),
  }));

  const serialBatches: SerialBatchRecord[] = batchRows.map((r) => ({
    id: Number(r.id),
    batchCode: String(r.batch_code),
    serialType: r.serial_type as SerialBatchRecord['serialType'],
    quantity: Number(r.quantity),
    label: String(r.label),
    createdAt: fromMysqlDateTimeRequired(r.created_at),
  }));

  const serialNumbers: SerialNumberRecord[] = serialRows.map((r) => ({
    id: Number(r.id),
    batchId: r.batch_id !== null ? Number(r.batch_id) : null,
    serialHash: String(r.serial_hash),
    maskedHint: String(r.masked_hint),
    serialType: r.serial_type as SerialNumberRecord['serialType'],
    targetPlanId: r.target_plan_id !== null ? Number(r.target_plan_id) : null,
    targetPackageId: r.target_package_id !== null ? Number(r.target_package_id) : null,
    customCredits: r.custom_credits !== null ? Number(r.custom_credits) : null,
    customDurationDays: r.custom_duration_days !== null ? Number(r.custom_duration_days) : null,
    status: r.status as SerialNumberRecord['status'],
    expiresAt: fromMysqlDateTime(r.expires_at),
    revokedAt: fromMysqlDateTime(r.revoked_at),
    revocationReason: r.revocation_reason ? String(r.revocation_reason) : null,
    createdAt: fromMysqlDateTimeRequired(r.created_at),
  }));

  const serialActivations: SerialActivationRecord[] = activationRows.map((r) => ({
    id: Number(r.id),
    serialId: Number(r.serial_id),
    userId: Number(r.user_id),
    grantedSubscriptionId: r.granted_subscription_id !== null ? Number(r.granted_subscription_id) : null,
    grantedCredits: Number(r.granted_credits),
    ipAddressHash: String(r.ip_address_hash || ''),
    activatedAt: fromMysqlDateTimeRequired(r.activated_at),
  }));

  const serialOrderRequests: SerialOrderRequestRecord[] = orderReqRows.map((r) => ({
    id: Number(r.id),
    orderCode: String(r.order_code),
    userId: Number(r.user_id),
    itemType: r.item_type as SerialOrderRequestRecord['itemType'],
    itemId: Number(r.item_id),
    itemCode: String(r.item_code),
    itemTitleAr: String(r.item_title_ar),
    itemTitleEn: String(r.item_title_en),
    amountCents: Number(r.amount_cents),
    currency: String(r.currency || 'USD'),
    note: String(r.note || ''),
    status: r.status as SerialOrderRequestRecord['status'],
    fulfillmentMode: r.fulfillment_mode ? (String(r.fulfillment_mode) as 'issue_code' | 'activate_directly') : null,
    issuedSerialId: r.issued_serial_id !== null ? Number(r.issued_serial_id) : null,
    issuedSerialHint: r.issued_serial_hint ? String(r.issued_serial_hint) : null,
    adminNote: r.admin_note ? String(r.admin_note) : null,
    createdAt: fromMysqlDateTimeRequired(r.created_at),
    updatedAt: fromMysqlDateTimeRequired(r.updated_at),
  }));

  const orders: OrderRecord[] = orderRows.map((r) => ({
    id: Number(r.id),
    orderNumber: String(r.order_number),
    userId: Number(r.user_id),
    orderType: r.order_type as OrderRecord['orderType'],
    planId: r.plan_id !== null ? Number(r.plan_id) : null,
    creditPackageId: r.credit_package_id !== null ? Number(r.credit_package_id) : null,
    amountCents: Number(r.amount_cents),
    currency: String(r.currency || 'USD'),
    status: (r.status === 'paid' || r.status === 'failed' ? r.status : 'pending') as OrderRecord['status'],
    fulfilledAt: fromMysqlDateTime(r.fulfilled_at),
    createdAt: fromMysqlDateTimeRequired(r.created_at),
  }));

  const payments: PaymentRecord[] = paymentRows.map((r) => ({
    id: Number(r.id),
    orderId: Number(r.order_id),
    userId: Number(r.user_id),
    provider: String(r.provider),
    providerTransactionId: String(r.provider_transaction_id || ''),
    amountCents: Number(r.amount_cents),
    currency: String(r.currency || 'USD'),
    status: (r.status === 'succeeded' || r.status === 'initiated'
      ? r.status
      : 'failed') as PaymentRecord['status'],
    paidAt: r.paid_at ? fromMysqlDateTime(r.paid_at) : null,
  }));

  const paymentWebhookEvents: PaymentWebhookEventRecord[] = webhookRows.map((r) => ({
    id: Number(r.id),
    provider: String(r.provider),
    providerEventId: String(r.provider_event_id),
    eventType: String(r.event_type),
    processingStatus: r.processing_status === 'processed' ? 'processed' : 'ignored',
    processedAt: fromMysqlDateTimeRequired(r.processed_at || r.created_at),
  }));

  const storageProviders: StorageProviderRecord[] = providerRows.map((r) => ({
    id: Number(r.id),
    code: String(r.code),
    driver: r.driver === 's3' ? 's3' : 'local',
    displayName: String(r.display_name),
    isActiveForWrites: toBool(r.is_active_for_writes),
    isReadable: toBool(r.is_readable),
    usedBytes: Number(r.used_bytes),
    quotaBytes: Number(r.quota_bytes || 0),
  }));

  const pdfDocuments: PdfDocumentRecord[] = pdfRows.map((r) => ({
    id: Number(r.id),
    userId: Number(r.user_id),
    documentToken: String(r.document_token),
    title: decodeUploadedFilename(String(r.title)),
    originalFilename: decodeUploadedFilename(String(r.original_filename)),
    storageProviderId: Number(r.storage_provider_id),
    storageKey: String(r.storage_key),
    mimeType: String(r.mime_type || 'application/pdf'),
    fileSizeBytes: Number(r.file_size_bytes),
    sha256Hash: String(r.sha256_hash),
    versionNumber: Number(r.version_number),
    isPasswordProtected: toBool(r.is_password_protected),
    accessPasswordHash: r.access_password_hash ? String(r.access_password_hash) : null,
    status: r.status as PdfDocumentRecord['status'],
    creditTransactionId: r.credit_transaction_id !== null ? Number(r.credit_transaction_id) : null,
    replacedAt: fromMysqlDateTime(r.replaced_at),
    deletedAt: fromMysqlDateTime(r.deleted_at),
    createdAt: fromMysqlDateTimeRequired(r.created_at),
    updatedAt: fromMysqlDateTimeRequired(r.updated_at),
  }));

  const qrCodes: QrCodeRecord[] = qrRows.map((r) => ({
    id: Number(r.id),
    pdfDocumentId: Number(r.pdf_document_id),
    targetPath: String(r.target_url),
    foregroundHex: String(r.foreground_hex),
    backgroundHex: String(r.background_hex),
    errorCorrection: r.error_correction as QrCodeRecord['errorCorrection'],
    totalScans: Number(r.total_scans),
    lastScannedAt: fromMysqlDateTime(r.last_scanned_at),
    isActive: toBool(r.is_active),
    createdAt: fromMysqlDateTimeRequired(r.created_at),
    updatedAt: fromMysqlDateTimeRequired(r.updated_at),
  }));

  const qrScanEvents: QrScanEventRecord[] = scanRows.map((r) => ({
    id: Number(r.id),
    qrCodeId: Number(r.qr_code_id),
    pdfDocumentId: Number(r.pdf_document_id),
    visitorIpHash: String(r.visitor_ip_hash),
    deviceType: r.device_type as QrScanEventRecord['deviceType'],
    osFamily: String(r.os_family || 'Other'),
    browserFamily: String(r.browser_family || 'Other'),
    refererHost: r.referer_host ? String(r.referer_host) : null,
    scannedAt: fromMysqlDateTimeRequired(r.scanned_at),
  }));

  const auditLogs: AuditLogRecord[] = auditRows.map((r) => ({
    id: Number(r.id),
    actorType: r.actor_type as AuditLogRecord['actorType'],
    actorId: r.actor_id !== null ? Number(r.actor_id) : null,
    action: String(r.action),
    targetType: r.target_type ? String(r.target_type) : null,
    targetId: r.target_id !== null ? Number(r.target_id) : null,
    metadata: parseJsonColumn<Record<string, unknown> | null>(r.metadata_json, null),
    createdAt: fromMysqlDateTimeRequired(r.created_at),
  }));

  const bioProfiles: BioProfileRecord[] = bioProfileRows.map((r) => ({
    id: Number(r.id),
    userId: Number(r.user_id),
    handle: String(r.handle),
    displayName: String(r.display_name),
    headline: String(r.headline || ''),
    bioText: String(r.bio_text || ''),
    avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
    avatarShape: (
      r.avatar_shape === 'square' || r.avatar_shape === 'banner' ? r.avatar_shape : 'circle'
    ) as BioAvatarShape,
    avatarSize:
      r.avatar_size !== null && r.avatar_size !== undefined
        ? Math.min(180, Math.max(64, Math.round(Number(r.avatar_size) || 96)))
        : 96,
    themePreset: (r.theme_preset || 'editorial_ivory') as BioThemePreset,
    buttonStyle: (r.button_style || 'soft') as BioButtonStyle,
    buttonDesign: (r.button_design || 'glass') as BioProfileRecord['buttonDesign'],
    cardShadow: (r.card_shadow || 'soft') as BioProfileRecord['cardShadow'],
    backgroundEffect: (r.background_effect || 'none') as BioProfileRecord['backgroundEffect'],
    customAccentHex: r.custom_accent_hex ? String(r.custom_accent_hex) : null,
    qrForegroundHex: String(r.qr_foreground_hex || '#0F172A'),
    qrBackgroundHex: String(r.qr_background_hex || '#FFFFFF'),
    qrErrorCorrection: (r.qr_error_correction || 'M') as 'L' | 'M' | 'Q' | 'H',
    socialLinks: parseJsonColumn<BioSocialItem[]>(r.social_links_json, []),
    vcardFields: {
      email: '',
      phone: '',
      company: '',
      jobTitle: '',
      location: '',
      website: '',
      ...parseJsonColumn<Partial<BioVcardFields>>(r.vcard_fields_json, {}),
    },
    isPublished: toBool(r.is_published),
    createdAt: fromMysqlDateTimeRequired(r.created_at),
    updatedAt: fromMysqlDateTimeRequired(r.updated_at),
  }));

  const bioLinks: BioLinkRecord[] = bioLinkRows.map((r) => ({
    id: Number(r.id),
    bioProfileId: Number(r.bio_profile_id),
    blockType: (r.block_type || 'link') as BioBlockType,
    iconKey: r.icon_key ? String(r.icon_key) : null,
    title: String(r.title),
    subtitle: String(r.subtitle || ''),
    url: String(r.url || ''),
    linkedPdfId: r.linked_pdf_id !== null ? Number(r.linked_pdf_id) : null,
    isHighlighted: toBool(r.is_highlighted),
    isActive: toBool(r.is_active),
    startsAt: fromMysqlDateTime(r.starts_at),
    endsAt: fromMysqlDateTime(r.ends_at),
    sortOrder: Number(r.sort_order || 0),
    clickCount: Number(r.click_count || 0),
    createdAt: fromMysqlDateTimeRequired(r.created_at),
    updatedAt: fromMysqlDateTimeRequired(r.updated_at),
  }));

  const bioEvents: BioEventRecord[] = bioEventRows.map((r) => ({
    id: Number(r.id),
    bioProfileId: Number(r.bio_profile_id),
    bioLinkId: r.bio_link_id !== null ? Number(r.bio_link_id) : null,
    eventType: r.event_type as BioEventRecord['eventType'],
    visitorIpHash: String(r.visitor_ip_hash),
    deviceType: (r.device_type || 'unknown') as BioEventRecord['deviceType'],
    osFamily: String(r.os_family || 'Other'),
    browserFamily: String(r.browser_family || 'Other'),
    refererHost: r.referer_host ? String(r.referer_host) : null,
    createdAt: fromMysqlDateTimeRequired(r.created_at),
  }));

  const bioInquiries: BioInquiryRecord[] = bioInquiryRows.map((r) => ({
    id: Number(r.id),
    bioProfileId: Number(r.bio_profile_id),
    bioLinkId: r.bio_link_id !== null ? Number(r.bio_link_id) : null,
    senderName: String(r.sender_name || ''),
    senderContact: String(r.sender_contact || ''),
    message: String(r.message || ''),
    status: (r.status === 'handled' ? 'handled' : 'new') as BioInquiryStatus,
    visitorIpHash: String(r.visitor_ip_hash || ''),
    createdAt: fromMysqlDateTimeRequired(r.created_at),
  }));

  const userPasskeys: UserPasskeyRecord[] = userPasskeyRows.map((r) => {
    const rawTransports = parseJsonColumn<unknown>(r.transports_json, []);
    const transports = Array.isArray(rawTransports)
      ? rawTransports.filter((t): t is string => typeof t === 'string')
      : [];
    return {
      id: Number(r.id),
      userId: Number(r.user_id),
      credentialId: String(r.credential_id || ''),
      publicKey: String(r.public_key || ''),
      counter: Number(r.counter || 0),
      deviceType: r.device_type === 'singleDevice' ? 'singleDevice' : 'multiDevice',
      backedUp: Boolean(r.backed_up),
      transports,
      label: String(r.label || 'Passkey'),
      createdAt: fromMysqlDateTimeRequired(r.created_at),
      lastUsedAt: fromMysqlDateTime(r.last_used_at),
    };
  });

  const rateLimits: RateLimitRecord[] = rateRows.map((r) => ({
    bucketKey: String(r.bucket_key),
    attempts: Number(r.attempts),
    windowResetAt: fromMysqlDateTimeRequired(r.window_reset_at),
    blockedUntil: fromMysqlDateTime(r.blocked_until),
  }));

  return {
    counters: {
      users: maxId(users),
      subscriptionPlans: maxId(subscriptionPlans),
      subscriptions: maxId(subscriptions),
      creditTransactions: maxId(creditTransactions),
      creditPackages: maxId(creditPackages),
      serialBatches: maxId(serialBatches),
      serialNumbers: maxId(serialNumbers),
      serialActivations: maxId(serialActivations),
      serialOrderRequests: maxId(serialOrderRequests),
      orders: maxId(orders),
      payments: maxId(payments),
      paymentWebhookEvents: maxId(paymentWebhookEvents),
      storageProviders: maxId(storageProviders),
      pdfDocuments: maxId(pdfDocuments),
      qrCodes: maxId(qrCodes),
      qrScanEvents: maxId(qrScanEvents),
      bioProfiles: maxId(bioProfiles),
      bioLinks: maxId(bioLinks),
      bioEvents: maxId(bioEvents),
      bioInquiries: maxId(bioInquiries),
      userPasskeys: maxId(userPasskeys),
      auditLogs: maxId(auditLogs),
    },
    adminConfig,
    salesSettings,
    users,
    userProfiles,
    subscriptionPlans,
    subscriptions,
    creditWallets,
    creditTransactions,
    creditPackages,
    serialBatches,
    serialNumbers,
    serialActivations,
    serialOrderRequests,
    orders,
    payments,
    paymentWebhookEvents,
    storageProviders,
    pdfDocuments,
    qrCodes,
    qrScanEvents,
    bioProfiles,
    bioLinks,
    bioEvents,
    bioInquiries,
    userPasskeys,
    auditLogs,
    rateLimits,
  };
}

function diffByKey<T>(
  beforeList: T[],
  afterList: T[],
  getKey: (item: T) => string | number
): { inserted: T[]; updated: T[]; deletedKeys: (string | number)[] } {
  const beforeMap = new Map<string | number, T>();
  const beforeJson = new Map<string | number, string>();
  for (const item of beforeList) {
    const key = getKey(item);
    beforeMap.set(key, item);
    beforeJson.set(key, JSON.stringify(item));
  }

  const afterKeys = new Set<string | number>();
  const inserted: T[] = [];
  const updated: T[] = [];

  for (const item of afterList) {
    const key = getKey(item);
    afterKeys.add(key);
    if (!beforeMap.has(key)) {
      inserted.push(item);
    } else if (beforeJson.get(key) !== JSON.stringify(item)) {
      updated.push(item);
    }
  }

  const deletedKeys: (string | number)[] = [];
  for (const key of beforeMap.keys()) {
    if (!afterKeys.has(key)) {
      deletedKeys.push(key);
    }
  }

  return { inserted, updated, deletedKeys };
}

export async function persistDiffToMySql(
  conn: PoolConnection,
  before: StoreState,
  after: StoreState
): Promise<void> {
  // 1. Settings
  if (JSON.stringify(before.adminConfig) !== JSON.stringify(after.adminConfig)) {
    await conn.query(
      `INSERT INTO app_settings (setting_key, setting_value_json) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value_json = VALUES(setting_value_json)`,
      ['admin_config', JSON.stringify(after.adminConfig)]
    );
  }
  if (JSON.stringify(before.salesSettings) !== JSON.stringify(after.salesSettings)) {
    await conn.query(
      `INSERT INTO app_settings (setting_key, setting_value_json) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value_json = VALUES(setting_value_json)`,
      ['sales_settings', JSON.stringify(after.salesSettings)]
    );
  }

  // Compute diffs for all tables
  const usersDiff = diffByKey(before.users, after.users, (r) => r.id);
  const profilesDiff = diffByKey(before.userProfiles, after.userProfiles, (r) => r.userId);
  const walletsDiff = diffByKey(before.creditWallets, after.creditWallets, (r) => r.userId);
  const plansDiff = diffByKey(before.subscriptionPlans, after.subscriptionPlans, (r) => r.id);
  const subsDiff = diffByKey(before.subscriptions, after.subscriptions, (r) => r.id);
  const pkgsDiff = diffByKey(before.creditPackages, after.creditPackages, (r) => r.id);
  const batchesDiff = diffByKey(before.serialBatches, after.serialBatches, (r) => r.id);
  const serialsDiff = diffByKey(before.serialNumbers, after.serialNumbers, (r) => r.id);
  const activationsDiff = diffByKey(before.serialActivations, after.serialActivations, (r) => r.id);
  const orderReqsDiff = diffByKey(before.serialOrderRequests, after.serialOrderRequests, (r) => r.id);
  const ordersDiff = diffByKey(before.orders, after.orders, (r) => r.id);
  const paymentsDiff = diffByKey(before.payments, after.payments, (r) => r.id);
  const webhooksDiff = diffByKey(before.paymentWebhookEvents, after.paymentWebhookEvents, (r) => r.id);
  const providersDiff = diffByKey(before.storageProviders, after.storageProviders, (r) => r.id);
  const txDiff = diffByKey(before.creditTransactions, after.creditTransactions, (r) => r.id);
  const pdfsDiff = diffByKey(before.pdfDocuments, after.pdfDocuments, (r) => r.id);
  const qrsDiff = diffByKey(before.qrCodes, after.qrCodes, (r) => r.id);
  const scansDiff = diffByKey(before.qrScanEvents, after.qrScanEvents, (r) => r.id);
  const bioProfilesDiff = diffByKey(before.bioProfiles, after.bioProfiles, (r) => r.id);
  const bioLinksDiff = diffByKey(before.bioLinks, after.bioLinks, (r) => r.id);
  const bioEventsDiff = diffByKey(before.bioEvents, after.bioEvents, (r) => r.id);
  const bioInquiriesDiff = diffByKey(before.bioInquiries, after.bioInquiries, (r) => r.id);
  const userPasskeysDiff = diffByKey(before.userPasskeys, after.userPasskeys, (r) => r.id);
  const auditsDiff = diffByKey(before.auditLogs, after.auditLogs, (r) => r.id);
  const ratesDiff = diffByKey(before.rateLimits, after.rateLimits, (r) => r.bucketKey);

  // 2. Inserts in parent-before-child FK order
  for (const u of usersDiff.inserted) {
    await conn.query(
      `INSERT INTO users (id, uuid, email, password_hash, status, failed_login_attempts, locked_until, last_login_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        u.id,
        u.uuid,
        u.email,
        u.passwordHash,
        u.status,
        u.failedLoginAttempts,
        toMysqlDateTime(u.lockedUntil),
        toMysqlDateTime(u.lastLoginAt),
        toMysqlDateTime(u.createdAt),
      ]
    );
  }
  for (const p of profilesDiff.inserted) {
    await conn.query(
      `INSERT INTO user_profiles (user_id, full_name, phone, phone_verified_at, company_name, preferred_locale, timezone, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.userId,
        p.fullName,
        p.phoneNumber ?? null,
        toMysqlDateTime(p.phoneVerifiedAt ?? null),
        p.companyName,
        p.preferredLocale,
        p.timezone,
        toMysqlDateTime(p.updatedAt),
      ]
    );
  }
  for (const w of walletsDiff.inserted) {
    await conn.query(
      `INSERT INTO credit_wallets (user_id, trial_credits_balance, subscription_credits_balance, purchased_credits_balance, lifetime_credits_consumed, version, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        w.userId,
        w.trialCreditsBalance,
        w.subscriptionCreditsBalance,
        w.purchasedCreditsBalance,
        w.lifetimeCreditsConsumed,
        w.version,
        toMysqlDateTime(w.updatedAt),
      ]
    );
  }
  for (const p of plansDiff.inserted) {
    await conn.query(
      `INSERT INTO subscription_plans (id, code, name_ar, name_en, description_ar, description_en, billing_interval, duration_days, price_cents, currency, credits_per_cycle, max_pdf_size_mb, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.id,
        p.code,
        p.nameAr,
        p.nameEn,
        p.descriptionAr,
        p.descriptionEn,
        p.billingInterval,
        p.durationDays,
        p.priceCents,
        p.currency,
        p.creditsPerCycle,
        p.maxPdfSizeMb,
        p.isActive ? 1 : 0,
        p.sortOrder,
      ]
    );
  }
  for (const pkg of pkgsDiff.inserted) {
    await conn.query(
      `INSERT INTO credit_packages (id, code, name_ar, name_en, credits_amount, price_cents, currency, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        pkg.id,
        pkg.code,
        pkg.nameAr,
        pkg.nameEn,
        pkg.creditsAmount,
        pkg.priceCents,
        pkg.currency,
        pkg.isActive ? 1 : 0,
        pkg.sortOrder,
      ]
    );
  }
  for (const s of subsDiff.inserted) {
    await conn.query(
      `INSERT INTO subscriptions (id, user_id, plan_id, status, source_type, source_reference_id, starts_at, ends_at, auto_renew, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        s.id,
        s.userId,
        s.planId,
        s.status,
        s.sourceType,
        s.sourceReferenceId,
        toMysqlDateTime(s.startsAt),
        toMysqlDateTime(s.endsAt),
        s.autoRenew ? 1 : 0,
        toMysqlDateTime(s.createdAt),
      ]
    );
  }
  for (const b of batchesDiff.inserted) {
    await conn.query(
      `INSERT INTO serial_batches (id, batch_code, serial_type, quantity, label, created_by_admin_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [b.id, b.batchCode, b.serialType, b.quantity, b.label, 1, toMysqlDateTime(b.createdAt)]
    );
  }
  for (const sn of serialsDiff.inserted) {
    await conn.query(
      `INSERT INTO serial_numbers (id, batch_id, serial_hash, masked_hint, serial_type, target_plan_id, target_package_id, custom_credits, custom_duration_days, status, expires_at, revoked_at, revocation_reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sn.id,
        sn.batchId,
        sn.serialHash,
        sn.maskedHint,
        sn.serialType,
        sn.targetPlanId,
        sn.targetPackageId,
        sn.customCredits,
        sn.customDurationDays,
        sn.status,
        toMysqlDateTime(sn.expiresAt),
        toMysqlDateTime(sn.revokedAt),
        sn.revocationReason,
        toMysqlDateTime(sn.createdAt),
      ]
    );
  }
  for (const sa of activationsDiff.inserted) {
    await conn.query(
      `INSERT INTO serial_activations (id, serial_id, user_id, granted_subscription_id, granted_credits, ip_address_hash, activated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        sa.id,
        sa.serialId,
        sa.userId,
        sa.grantedSubscriptionId,
        sa.grantedCredits,
        sa.ipAddressHash,
        toMysqlDateTime(sa.activatedAt),
      ]
    );
  }
  for (const sor of orderReqsDiff.inserted) {
    await conn.query(
      `INSERT INTO serial_order_requests (id, order_code, user_id, item_type, item_id, item_code, item_title_ar, item_title_en, amount_cents, currency, note, status, fulfillment_mode, issued_serial_id, issued_serial_hint, admin_note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sor.id,
        sor.orderCode,
        sor.userId,
        sor.itemType,
        sor.itemId,
        sor.itemCode,
        sor.itemTitleAr,
        sor.itemTitleEn,
        sor.amountCents,
        sor.currency,
        sor.note,
        sor.status,
        sor.fulfillmentMode,
        sor.issuedSerialId,
        sor.issuedSerialHint,
        sor.adminNote,
        toMysqlDateTime(sor.createdAt),
        toMysqlDateTime(sor.updatedAt),
      ]
    );
  }
  for (const ord of ordersDiff.inserted) {
    await conn.query(
      `INSERT INTO orders (id, order_number, user_id, order_type, plan_id, credit_package_id, amount_cents, currency, status, fulfilled_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ord.id,
        ord.orderNumber,
        ord.userId,
        ord.orderType,
        ord.planId,
        ord.creditPackageId,
        ord.amountCents,
        ord.currency,
        ord.status,
        toMysqlDateTime(ord.fulfilledAt),
        toMysqlDateTime(ord.createdAt),
      ]
    );
  }
  for (const pay of paymentsDiff.inserted) {
    await conn.query(
      `INSERT INTO payments (id, order_id, user_id, provider, provider_transaction_id, amount_cents, currency, status, paid_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        pay.id,
        pay.orderId,
        pay.userId,
        pay.provider,
        pay.providerTransactionId,
        pay.amountCents,
        pay.currency,
        pay.status,
        toMysqlDateTime(pay.paidAt),
      ]
    );
  }
  for (const wh of webhooksDiff.inserted) {
    await conn.query(
      `INSERT INTO payment_webhook_events (id, provider, provider_event_id, event_type, processing_status, payload_hash, processed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [wh.id, wh.provider, wh.providerEventId, wh.eventType, wh.processingStatus, '', toMysqlDateTime(wh.processedAt)]
    );
  }
  for (const sp of providersDiff.inserted) {
    await conn.query(
      `INSERT INTO storage_providers (id, code, driver, display_name, config_reference, is_active_for_writes, is_readable, used_bytes, quota_bytes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sp.id,
        sp.code,
        sp.driver,
        sp.displayName,
        sp.code,
        sp.isActiveForWrites ? 1 : 0,
        sp.isReadable ? 1 : 0,
        sp.usedBytes,
        sp.quotaBytes,
      ]
    );
  }
  for (const tx of txDiff.inserted) {
    await conn.query(
      `INSERT INTO credit_transactions (id, user_id, wallet_bucket, transaction_type, amount_delta, balance_after, reference_type, reference_id, idempotency_key, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        tx.id,
        tx.userId,
        tx.walletBucket,
        tx.transactionType,
        tx.amountDelta,
        tx.balanceAfter,
        tx.referenceType,
        tx.referenceId,
        tx.idempotencyKey,
        tx.note ? tx.note.slice(0, 255) : null,
        toMysqlDateTime(tx.createdAt),
      ]
    );
  }
  for (const doc of pdfsDiff.inserted) {
    await conn.query(
      `INSERT INTO pdf_documents (id, user_id, document_token, title, original_filename, storage_provider_id, storage_key, mime_type, file_size_bytes, sha256_hash, version_number, is_password_protected, access_password_hash, status, credit_transaction_id, replaced_at, deleted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        doc.id,
        doc.userId,
        doc.documentToken,
        doc.title,
        doc.originalFilename,
        doc.storageProviderId,
        doc.storageKey,
        doc.mimeType,
        doc.fileSizeBytes,
        doc.sha256Hash,
        doc.versionNumber,
        doc.isPasswordProtected ? 1 : 0,
        doc.accessPasswordHash,
        doc.status,
        doc.creditTransactionId,
        toMysqlDateTime(doc.replacedAt),
        toMysqlDateTime(doc.deletedAt),
        toMysqlDateTime(doc.createdAt),
        toMysqlDateTime(doc.updatedAt),
      ]
    );
  }
  for (const qr of qrsDiff.inserted) {
    await conn.query(
      `INSERT INTO qr_codes (id, pdf_document_id, target_url, foreground_hex, background_hex, error_correction, total_scans, last_scanned_at, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        qr.id,
        qr.pdfDocumentId,
        qr.targetPath,
        qr.foregroundHex,
        qr.backgroundHex,
        qr.errorCorrection,
        qr.totalScans,
        toMysqlDateTime(qr.lastScannedAt),
        qr.isActive ? 1 : 0,
        toMysqlDateTime(qr.createdAt),
        toMysqlDateTime(qr.updatedAt),
      ]
    );
  }
  for (const ev of scansDiff.inserted) {
    await conn.query(
      `INSERT INTO qr_scan_events (id, qr_code_id, pdf_document_id, visitor_ip_hash, device_type, os_family, browser_family, referer_host, scanned_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ev.id,
        ev.qrCodeId,
        ev.pdfDocumentId,
        ev.visitorIpHash,
        ev.deviceType,
        ev.osFamily,
        ev.browserFamily,
        ev.refererHost,
        toMysqlDateTime(ev.scannedAt),
      ]
    );
  }
  for (const bp of bioProfilesDiff.inserted) {
    await conn.query(
      `INSERT INTO bio_profiles (id, user_id, handle, display_name, headline, bio_text, avatar_url, avatar_shape, avatar_size, theme_preset, button_style, button_design, card_shadow, background_effect, custom_accent_hex, qr_foreground_hex, qr_background_hex, qr_error_correction, social_links_json, vcard_fields_json, is_published, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bp.id,
        bp.userId,
        bp.handle,
        bp.displayName,
        bp.headline,
        bp.bioText,
        bp.avatarUrl,
        bp.avatarShape || 'circle',
        bp.avatarSize ?? 96,
        bp.themePreset,
        bp.buttonStyle,
        bp.buttonDesign || 'glass',
        bp.cardShadow || 'soft',
        bp.backgroundEffect || 'none',
        bp.customAccentHex || null,
        bp.qrForegroundHex,
        bp.qrBackgroundHex,
        bp.qrErrorCorrection,
        JSON.stringify(bp.socialLinks),
        JSON.stringify(bp.vcardFields),
        bp.isPublished ? 1 : 0,
        toMysqlDateTime(bp.createdAt),
        toMysqlDateTime(bp.updatedAt),
      ]
    );
  }
  for (const bl of bioLinksDiff.inserted) {
    await conn.query(
      `INSERT INTO bio_links (id, bio_profile_id, block_type, icon_key, title, subtitle, url, linked_pdf_id, is_highlighted, is_active, starts_at, ends_at, sort_order, click_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bl.id,
        bl.bioProfileId,
        bl.blockType,
        bl.iconKey ?? null,
        bl.title,
        bl.subtitle,
        bl.url,
        bl.linkedPdfId,
        bl.isHighlighted ? 1 : 0,
        bl.isActive ? 1 : 0,
        toMysqlDateTime(bl.startsAt),
        toMysqlDateTime(bl.endsAt),
        bl.sortOrder,
        bl.clickCount,
        toMysqlDateTime(bl.createdAt),
        toMysqlDateTime(bl.updatedAt),
      ]
    );
  }
  for (const be of bioEventsDiff.inserted) {
    await conn.query(
      `INSERT INTO bio_events (id, bio_profile_id, bio_link_id, event_type, visitor_ip_hash, device_type, os_family, browser_family, referer_host, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        be.id,
        be.bioProfileId,
        be.bioLinkId,
        be.eventType,
        be.visitorIpHash,
        be.deviceType,
        be.osFamily,
        be.browserFamily,
        be.refererHost,
        toMysqlDateTime(be.createdAt),
      ]
    );
  }
  for (const bi of bioInquiriesDiff.inserted) {
    await conn.query(
      `INSERT INTO bio_inquiries (id, bio_profile_id, bio_link_id, sender_name, sender_contact, message, status, visitor_ip_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bi.id,
        bi.bioProfileId,
        bi.bioLinkId,
        bi.senderName,
        bi.senderContact,
        bi.message,
        bi.status,
        bi.visitorIpHash,
        toMysqlDateTime(bi.createdAt),
      ]
    );
  }
  for (const pk of userPasskeysDiff.inserted) {
    await conn.query(
      `INSERT INTO user_passkeys (id, user_id, credential_id, public_key, counter, device_type, backed_up, transports_json, label, created_at, last_used_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        pk.id,
        pk.userId,
        pk.credentialId,
        pk.publicKey,
        pk.counter,
        pk.deviceType,
        pk.backedUp ? 1 : 0,
        JSON.stringify(pk.transports || []),
        pk.label.slice(0, 120),
        toMysqlDateTime(pk.createdAt),
        toMysqlDateTime(pk.lastUsedAt),
      ]
    );
  }
  for (const log of auditsDiff.inserted) {
    await conn.query(
      `INSERT INTO audit_logs (id, actor_type, actor_id, action, target_type, target_id, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        log.id,
        log.actorType,
        log.actorId,
        log.action.slice(0, 100),
        log.targetType,
        log.targetId,
        log.metadata ? JSON.stringify(log.metadata) : null,
        toMysqlDateTime(log.createdAt),
      ]
    );
  }
  for (const rl of ratesDiff.inserted) {
    await conn.query(
      `INSERT INTO rate_limits (bucket_key, attempts, window_reset_at, blocked_until)
       VALUES (?, ?, ?, ?)`,
      [rl.bucketKey, rl.attempts, toMysqlDateTime(rl.windowResetAt), toMysqlDateTime(rl.blockedUntil)]
    );
  }

  // 3. Updates
  for (const u of usersDiff.updated) {
    await conn.query(
      `UPDATE users SET status = ?, failed_login_attempts = ?, locked_until = ?, last_login_at = ?, password_hash = ? WHERE id = ?`,
      [u.status, u.failedLoginAttempts, toMysqlDateTime(u.lockedUntil), toMysqlDateTime(u.lastLoginAt), u.passwordHash, u.id]
    );
  }
  for (const p of profilesDiff.updated) {
    await conn.query(
      `UPDATE user_profiles SET full_name = ?, phone = ?, phone_verified_at = ?, company_name = ?, preferred_locale = ?, timezone = ?, updated_at = ? WHERE user_id = ?`,
      [
        p.fullName,
        p.phoneNumber ?? null,
        toMysqlDateTime(p.phoneVerifiedAt ?? null),
        p.companyName,
        p.preferredLocale,
        p.timezone,
        toMysqlDateTime(p.updatedAt),
        p.userId,
      ]
    );
  }
  for (const w of walletsDiff.updated) {
    await conn.query(
      `UPDATE credit_wallets SET trial_credits_balance = ?, subscription_credits_balance = ?, purchased_credits_balance = ?, lifetime_credits_consumed = ?, version = ?, updated_at = ? WHERE user_id = ?`,
      [
        w.trialCreditsBalance,
        w.subscriptionCreditsBalance,
        w.purchasedCreditsBalance,
        w.lifetimeCreditsConsumed,
        w.version,
        toMysqlDateTime(w.updatedAt),
        w.userId,
      ]
    );
  }
  for (const p of plansDiff.updated) {
    await conn.query(
      `UPDATE subscription_plans SET name_ar = ?, name_en = ?, description_ar = ?, description_en = ?, billing_interval = ?, duration_days = ?, price_cents = ?, currency = ?, credits_per_cycle = ?, max_pdf_size_mb = ?, is_active = ?, sort_order = ? WHERE id = ?`,
      [
        p.nameAr,
        p.nameEn,
        p.descriptionAr,
        p.descriptionEn,
        p.billingInterval,
        p.durationDays,
        p.priceCents,
        p.currency,
        p.creditsPerCycle,
        p.maxPdfSizeMb,
        p.isActive ? 1 : 0,
        p.sortOrder,
        p.id,
      ]
    );
  }
  for (const pkg of pkgsDiff.updated) {
    await conn.query(
      `UPDATE credit_packages SET name_ar = ?, name_en = ?, credits_amount = ?, price_cents = ?, currency = ?, is_active = ?, sort_order = ? WHERE id = ?`,
      [pkg.nameAr, pkg.nameEn, pkg.creditsAmount, pkg.priceCents, pkg.currency, pkg.isActive ? 1 : 0, pkg.sortOrder, pkg.id]
    );
  }
  for (const s of subsDiff.updated) {
    await conn.query(`UPDATE subscriptions SET status = ?, ends_at = ?, auto_renew = ? WHERE id = ?`, [
      s.status,
      toMysqlDateTime(s.endsAt),
      s.autoRenew ? 1 : 0,
      s.id,
    ]);
  }
  for (const sn of serialsDiff.updated) {
    await conn.query(
      `UPDATE serial_numbers SET status = ?, revoked_at = ?, revocation_reason = ? WHERE id = ?`,
      [sn.status, toMysqlDateTime(sn.revokedAt), sn.revocationReason, sn.id]
    );
  }
  for (const sor of orderReqsDiff.updated) {
    await conn.query(
      `UPDATE serial_order_requests SET status = ?, fulfillment_mode = ?, issued_serial_id = ?, issued_serial_hint = ?, admin_note = ?, updated_at = ? WHERE id = ?`,
      [
        sor.status,
        sor.fulfillmentMode,
        sor.issuedSerialId,
        sor.issuedSerialHint,
        sor.adminNote,
        toMysqlDateTime(sor.updatedAt),
        sor.id,
      ]
    );
  }
  for (const ord of ordersDiff.updated) {
    await conn.query(
      `UPDATE orders SET status = ?, fulfilled_at = ? WHERE id = ?`,
      [ord.status, toMysqlDateTime(ord.fulfilledAt), ord.id]
    );
  }
  for (const pay of paymentsDiff.updated) {
    await conn.query(
      `UPDATE payments SET provider_transaction_id = ?, status = ?, paid_at = ? WHERE id = ?`,
      [pay.providerTransactionId || null, pay.status, toMysqlDateTime(pay.paidAt), pay.id]
    );
  }
  for (const sp of providersDiff.updated) {
    await conn.query(
      `UPDATE storage_providers SET is_active_for_writes = ?, is_readable = ?, used_bytes = ?, quota_bytes = ? WHERE id = ?`,
      [sp.isActiveForWrites ? 1 : 0, sp.isReadable ? 1 : 0, sp.usedBytes, sp.quotaBytes, sp.id]
    );
  }
  for (const doc of pdfsDiff.updated) {
    await conn.query(
      `UPDATE pdf_documents SET title = ?, original_filename = ?, storage_key = ?, file_size_bytes = ?, sha256_hash = ?, version_number = ?, is_password_protected = ?, access_password_hash = ?, status = ?, replaced_at = ?, deleted_at = ?, updated_at = ? WHERE id = ?`,
      [
        doc.title,
        doc.originalFilename,
        doc.storageKey,
        doc.fileSizeBytes,
        doc.sha256Hash,
        doc.versionNumber,
        doc.isPasswordProtected ? 1 : 0,
        doc.accessPasswordHash,
        doc.status,
        toMysqlDateTime(doc.replacedAt),
        toMysqlDateTime(doc.deletedAt),
        toMysqlDateTime(doc.updatedAt),
        doc.id,
      ]
    );
  }
  for (const qr of qrsDiff.updated) {
    await conn.query(
      `UPDATE qr_codes SET target_url = ?, foreground_hex = ?, background_hex = ?, error_correction = ?, total_scans = ?, last_scanned_at = ?, is_active = ?, updated_at = ? WHERE id = ?`,
      [
        qr.targetPath,
        qr.foregroundHex,
        qr.backgroundHex,
        qr.errorCorrection,
        qr.totalScans,
        toMysqlDateTime(qr.lastScannedAt),
        qr.isActive ? 1 : 0,
        toMysqlDateTime(qr.updatedAt),
        qr.id,
      ]
    );
  }
  for (const bp of bioProfilesDiff.updated) {
    await conn.query(
      `UPDATE bio_profiles SET handle = ?, display_name = ?, headline = ?, bio_text = ?, avatar_url = ?, avatar_shape = ?, avatar_size = ?, theme_preset = ?, button_style = ?, button_design = ?, card_shadow = ?, background_effect = ?, custom_accent_hex = ?, qr_foreground_hex = ?, qr_background_hex = ?, qr_error_correction = ?, social_links_json = ?, vcard_fields_json = ?, is_published = ?, updated_at = ? WHERE id = ?`,
      [
        bp.handle,
        bp.displayName,
        bp.headline,
        bp.bioText,
        bp.avatarUrl,
        bp.avatarShape || 'circle',
        bp.avatarSize ?? 96,
        bp.themePreset,
        bp.buttonStyle,
        bp.buttonDesign || 'glass',
        bp.cardShadow || 'soft',
        bp.backgroundEffect || 'none',
        bp.customAccentHex || null,
        bp.qrForegroundHex,
        bp.qrBackgroundHex,
        bp.qrErrorCorrection,
        JSON.stringify(bp.socialLinks),
        JSON.stringify(bp.vcardFields),
        bp.isPublished ? 1 : 0,
        toMysqlDateTime(bp.updatedAt),
        bp.id,
      ]
    );
  }
  for (const bl of bioLinksDiff.updated) {
    await conn.query(
      `UPDATE bio_links SET block_type = ?, icon_key = ?, title = ?, subtitle = ?, url = ?, linked_pdf_id = ?, is_highlighted = ?, is_active = ?, starts_at = ?, ends_at = ?, sort_order = ?, click_count = ?, updated_at = ? WHERE id = ?`,
      [
        bl.blockType,
        bl.iconKey ?? null,
        bl.title,
        bl.subtitle,
        bl.url,
        bl.linkedPdfId,
        bl.isHighlighted ? 1 : 0,
        bl.isActive ? 1 : 0,
        toMysqlDateTime(bl.startsAt),
        toMysqlDateTime(bl.endsAt),
        bl.sortOrder,
        bl.clickCount,
        toMysqlDateTime(bl.updatedAt),
        bl.id,
      ]
    );
  }
  for (const bi of bioInquiriesDiff.updated) {
    await conn.query(
      `UPDATE bio_inquiries SET status = ? WHERE id = ?`,
      [bi.status, bi.id]
    );
  }
  for (const pk of userPasskeysDiff.updated) {
    await conn.query(
      `UPDATE user_passkeys SET counter = ?, backed_up = ?, label = ?, last_used_at = ? WHERE id = ?`,
      [pk.counter, pk.backedUp ? 1 : 0, pk.label.slice(0, 120), toMysqlDateTime(pk.lastUsedAt), pk.id]
    );
  }
  for (const rl of ratesDiff.updated) {
    await conn.query(
      `UPDATE rate_limits SET attempts = ?, window_reset_at = ?, blocked_until = ? WHERE bucket_key = ?`,
      [rl.attempts, toMysqlDateTime(rl.windowResetAt), toMysqlDateTime(rl.blockedUntil), rl.bucketKey]
    );
  }

  // 4. Deletions in child-before-parent FK order
  for (const id of userPasskeysDiff.deletedKeys) {
    await conn.query('DELETE FROM user_passkeys WHERE id = ?', [id]);
  }
  for (const id of bioInquiriesDiff.deletedKeys) {
    await conn.query('DELETE FROM bio_inquiries WHERE id = ?', [id]);
  }
  for (const id of bioEventsDiff.deletedKeys) {
    await conn.query('DELETE FROM bio_events WHERE id = ?', [id]);
  }
  for (const id of bioLinksDiff.deletedKeys) {
    await conn.query('DELETE FROM bio_links WHERE id = ?', [id]);
  }
  for (const id of bioProfilesDiff.deletedKeys) {
    await conn.query('DELETE FROM bio_profiles WHERE id = ?', [id]);
  }
  for (const id of scansDiff.deletedKeys) {
    await conn.query('DELETE FROM qr_scan_events WHERE id = ?', [id]);
  }
  for (const id of qrsDiff.deletedKeys) {
    await conn.query('DELETE FROM qr_codes WHERE id = ?', [id]);
  }
  for (const id of pdfsDiff.deletedKeys) {
    await conn.query('DELETE FROM pdf_documents WHERE id = ?', [id]);
  }
  for (const id of activationsDiff.deletedKeys) {
    await conn.query('DELETE FROM serial_activations WHERE id = ?', [id]);
  }
  for (const id of orderReqsDiff.deletedKeys) {
    await conn.query('DELETE FROM serial_order_requests WHERE id = ?', [id]);
  }
  for (const id of paymentsDiff.deletedKeys) {
    await conn.query('DELETE FROM payments WHERE id = ?', [id]);
  }
  for (const id of ordersDiff.deletedKeys) {
    await conn.query('DELETE FROM orders WHERE id = ?', [id]);
  }
  for (const id of subsDiff.deletedKeys) {
    await conn.query('DELETE FROM subscriptions WHERE id = ?', [id]);
  }
  for (const id of txDiff.deletedKeys) {
    await conn.query('DELETE FROM credit_transactions WHERE id = ?', [id]);
  }
  for (const userId of walletsDiff.deletedKeys) {
    await conn.query('DELETE FROM credit_wallets WHERE user_id = ?', [userId]);
  }
  for (const userId of profilesDiff.deletedKeys) {
    await conn.query('DELETE FROM user_profiles WHERE user_id = ?', [userId]);
  }
  for (const id of usersDiff.deletedKeys) {
    await conn.query('DELETE FROM users WHERE id = ?', [id]);
  }
  for (const id of plansDiff.deletedKeys) {
    await conn.query('DELETE FROM subscription_plans WHERE id = ?', [id]);
  }
  for (const id of pkgsDiff.deletedKeys) {
    await conn.query('DELETE FROM credit_packages WHERE id = ?', [id]);
  }
  for (const bucketKey of ratesDiff.deletedKeys) {
    await conn.query('DELETE FROM rate_limits WHERE bucket_key = ?', [bucketKey]);
  }
}

const STORED_FILE_CHUNK_BYTES = 512 * 1024;

async function ensureStoredFilesSchema(): Promise<void> {
  if (global._mrfqrMysqlFilesSchemaReady) {
    return global._mrfqrMysqlFilesSchemaReady;
  }
  const now = Date.now();
  if (global._mrfqrMysqlFilesSchemaFailedUntil && now < global._mrfqrMysqlFilesSchemaFailedUntil) {
    const err = new Error('Database connection limit reached (ER_USER_LIMIT_REACHED).') as Error & { code?: string };
    err.code = 'ER_USER_LIMIT_REACHED';
    throw err;
  }
  global._mrfqrMysqlFilesSchemaReady = (async () => {
    let conn: PoolConnection | null = null;
    try {
      const pool = getMySqlPool();
      conn = await pool.getConnection();
      await conn.query(`CREATE TABLE IF NOT EXISTS \`stored_files\` (
        \`storage_key\` VARCHAR(255) NOT NULL,
        \`mime_type\` VARCHAR(120) NOT NULL DEFAULT 'application/octet-stream',
        \`size_bytes\` BIGINT UNSIGNED NOT NULL,
        \`sha256_hash\` CHAR(64) NOT NULL,
        \`chunk_count\` INT UNSIGNED NOT NULL DEFAULT 1,
        \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`storage_key\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

      await conn.query(`CREATE TABLE IF NOT EXISTS \`stored_file_chunks\` (
        \`storage_key\` VARCHAR(255) NOT NULL,
        \`chunk_index\` INT UNSIGNED NOT NULL,
        \`chunk_data\` MEDIUMBLOB NOT NULL,
        PRIMARY KEY (\`storage_key\`, \`chunk_index\`),
        CONSTRAINT \`fk_sfc_file\`
          FOREIGN KEY (\`storage_key\`) REFERENCES \`stored_files\` (\`storage_key\`)
          ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
      global._mrfqrMysqlFilesSchemaFailedUntil = undefined;
    } catch (err) {
      global._mrfqrMysqlFilesSchemaReady = undefined;
      global._mrfqrMysqlFilesSchemaFailedUntil =
        Date.now() + (isMySqlConnectionLimitError(err) ? 300000 : 20000);
      throw err;
    } finally {
      if (conn) conn.release();
    }
  })();
  return global._mrfqrMysqlFilesSchemaReady;
}

export async function saveStoredFileToMySql(
  storageKey: string,
  buffer: Buffer,
  mimeType: string,
  sha256Hash: string
): Promise<void> {
  await ensureStoredFilesSchema();
  const pool = getMySqlPool();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('DELETE FROM stored_files WHERE storage_key = ?', [storageKey]);
    const totalBytes = buffer.length;
    const chunkCount = Math.max(1, Math.ceil(totalBytes / STORED_FILE_CHUNK_BYTES));
    await conn.query(
      `INSERT INTO stored_files (storage_key, mime_type, size_bytes, sha256_hash, chunk_count)
       VALUES (?, ?, ?, ?, ?)`,
      [storageKey, mimeType, totalBytes, sha256Hash, chunkCount]
    );

    if (totalBytes === 0) {
      await conn.query(
        'INSERT INTO stored_file_chunks (storage_key, chunk_index, chunk_data) VALUES (?, ?, ?)',
        [storageKey, 0, Buffer.alloc(0)]
      );
    } else {
      for (let idx = 0; idx < chunkCount; idx += 1) {
        const start = idx * STORED_FILE_CHUNK_BYTES;
        const end = Math.min(totalBytes, start + STORED_FILE_CHUNK_BYTES);
        const slice = buffer.subarray(start, end);
        await conn.query(
          'INSERT INTO stored_file_chunks (storage_key, chunk_index, chunk_data) VALUES (?, ?, ?)',
          [storageKey, idx, slice]
        );
      }
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function loadStoredFileFromMySql(storageKey: string): Promise<Buffer | null> {
  await ensureStoredFilesSchema();
  const pool = getMySqlPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT chunk_data FROM stored_file_chunks WHERE storage_key = ? ORDER BY chunk_index ASC',
    [storageKey]
  );
  if (rows.length === 0) {
    return null;
  }
  const buffers = rows.map((r) =>
    Buffer.isBuffer(r.chunk_data) ? r.chunk_data : Buffer.from(r.chunk_data)
  );
  return Buffer.concat(buffers);
}

export async function deleteStoredFileFromMySql(storageKey: string): Promise<void> {
  await ensureStoredFilesSchema();
  const pool = getMySqlPool();
  await pool.query('DELETE FROM stored_files WHERE storage_key = ?', [storageKey]);
}

