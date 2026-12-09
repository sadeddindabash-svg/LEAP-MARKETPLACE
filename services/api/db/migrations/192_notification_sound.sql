-- patch-notify-sound: users.notification_sound: false = no chime in the portals and silent phone pushes for this account. On by default.
ALTER TABLE users ADD COLUMN IF NOT EXISTS notification_sound boolean NOT NULL DEFAULT true;
