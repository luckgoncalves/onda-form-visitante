-- Marca quando saiu o lembrete automático de 2 dias antes do culto (cron /api/cron/lembretes-escala).
-- Rodar antes do deploy do código que usa a coluna.
ALTER TABLE `Escala` ADD COLUMN `lembreteEnviadoEm` DATETIME(3) NULL;
