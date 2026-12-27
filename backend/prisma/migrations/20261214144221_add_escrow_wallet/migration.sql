-- CreateTable
CREATE TABLE "escrow_transactions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "order_id" INTEGER NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "merchant_id" INTEGER NOT NULL,
    "gross_amount" REAL NOT NULL,
    "commission_amount" REAL NOT NULL,
    "merchant_amount" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'held',
    "held_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "released_at" DATETIME,
    "refunded_at" DATETIME,
    CONSTRAINT "escrow_transactions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "escrow_transactions_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "escrow_transactions_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payout_requests" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "merchant_id" INTEGER NOT NULL,
    "amount" REAL NOT NULL,
    "bank_name" TEXT NOT NULL,
    "account_number" TEXT NOT NULL,
    "account_name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "note" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" DATETIME,
    CONSTRAINT "payout_requests_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_orders" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "user_id" INTEGER NOT NULL,
    "merchant_id" INTEGER NOT NULL,
    "order_number" TEXT NOT NULL,
    "subtotal" REAL NOT NULL,
    "commission_rate" REAL NOT NULL DEFAULT 5.0,
    "commission" REAL NOT NULL,
    "total" REAL NOT NULL,
    "order_status" TEXT NOT NULL DEFAULT 'awaiting_merchant',
    "pickup_code" TEXT,
    "rejection_reason" TEXT,
    "expires_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "orders_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_orders" ("commission", "commission_rate", "created_at", "expires_at", "id", "merchant_id", "order_number", "order_status", "pickup_code", "rejection_reason", "subtotal", "total", "updated_at", "user_id") SELECT "commission", "commission_rate", "created_at", "expires_at", "id", "merchant_id", "order_number", "order_status", "pickup_code", "rejection_reason", "subtotal", "total", "updated_at", "user_id" FROM "orders";
DROP TABLE "orders";
ALTER TABLE "new_orders" RENAME TO "orders";
CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");
CREATE INDEX "idx_orders_user" ON "orders"("user_id");
CREATE INDEX "idx_orders_merchant_status" ON "orders"("merchant_id", "order_status");
CREATE INDEX "idx_orders_pickup" ON "orders"("pickup_code");
CREATE TABLE "new_users" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "phone" TEXT,
    "role" TEXT NOT NULL DEFAULT 'customer',
    "wallet_balance" REAL NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);
INSERT INTO "new_users" ("created_at", "email", "id", "name", "password", "phone", "role", "updated_at") SELECT "created_at", "email", "id", "name", "password", "phone", "role", "updated_at" FROM "users";
DROP TABLE "users";
ALTER TABLE "new_users" RENAME TO "users";
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "escrow_transactions_order_id_key" ON "escrow_transactions"("order_id");

-- CreateIndex
CREATE INDEX "idx_escrow_merchant_status" ON "escrow_transactions"("merchant_id", "status");

-- CreateIndex
CREATE INDEX "idx_payout_merchant_status" ON "payout_requests"("merchant_id", "status");
