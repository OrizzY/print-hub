-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_merchants" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "user_id" INTEGER NOT NULL,
    "store_name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "operating_hours" TEXT,
    "bank_name" TEXT NOT NULL DEFAULT '',
    "bank_account_number" TEXT NOT NULL DEFAULT '',
    "bank_account_name" TEXT NOT NULL DEFAULT '',
    "is_open" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "merchants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_merchants" ("address", "created_at", "id", "is_open", "operating_hours", "phone", "status", "store_name", "updated_at", "user_id") SELECT "address", "created_at", "id", "is_open", "operating_hours", "phone", "status", "store_name", "updated_at", "user_id" FROM "merchants";
DROP TABLE "merchants";
ALTER TABLE "new_merchants" RENAME TO "merchants";
CREATE UNIQUE INDEX "merchants_user_id_key" ON "merchants"("user_id");
CREATE INDEX "idx_merchants_status" ON "merchants"("status");
CREATE INDEX "idx_merchants_store_name" ON "merchants"("store_name");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
