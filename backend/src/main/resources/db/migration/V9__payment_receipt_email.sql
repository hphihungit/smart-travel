ALTER TABLE payment_order
    ADD COLUMN receipt_email_sent BOOLEAN NOT NULL DEFAULT FALSE;
