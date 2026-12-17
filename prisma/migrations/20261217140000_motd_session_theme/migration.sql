-- Automatische Anzeige bis einschließlich 31. Januar 2027 (Europe/Berlin).
-- Das feste Veröffentlichungsdatum erhält den Eintrag auch bei späteren Installationen im Archiv.
WITH publication AS (
  SELECT
    TIMESTAMPTZ '2026-12-17 00:00:00 Europe/Berlin' AT TIME ZONE 'UTC' AS starts_at,
    TIMESTAMPTZ '2027-02-01 00:00:00 Europe/Berlin' AT TIME ZONE 'UTC' AS ends_at,
    CURRENT_TIMESTAMP AT TIME ZONE 'UTC' AS created_at
), published AS (
  INSERT INTO "Motd" (
    "id", "status", "priority", "startsAt", "endsAt", "visibleInArchive",
    "contentVersion", "templateId", "createdAt", "updatedAt"
  )
  SELECT
    'd46f5d52-64cb-4540-bbb7-eeaa0589b9e0', 'PUBLISHED'::"MotdStatus", 130,
    starts_at, ends_at, true, 1, NULL, created_at, created_at
  FROM publication
  ON CONFLICT ("id") DO NOTHING
  RETURNING "id"
)
INSERT INTO "MotdLocale" ("id", "motdId", "locale", "markdown")
SELECT gen_random_uuid()::text, published."id", content.locale, content.markdown
FROM published
CROSS JOIN (VALUES
  ('de', $mdde$## Du bestimmst das Design für deine ganze Gruppe

Aus der Erwachsenenbildung kam ein Wunsch, den wir gut nachvollziehen können. Wer ernste Themen vermittelt, möchte auch auf den Bildschirmen der Teilnehmenden ein seriöses Design.

**Das ist jetzt möglich.** Als Host wählst du »Seriös« oder »Spielerisch«. Deine Wahl gilt automatisch für alle Teilnehmenden. Wechselst du während der Session das Design, sehen alle die Änderung sofort. Nach dem Verlassen der Session gilt wieder die persönliche Einstellung.

**Dein Feedback macht arsnova besser.** Wir nehmen jede konstruktive Rückmeldung ernst und setzen Verbesserungsvorschläge innerhalb weniger Tage um.$mdde$),
  ('en', $mden$## You choose the theme for your whole group

An adult educator asked us for a way to choose a theme for the whole class. We could see why. When you’re teaching a serious topic, you want the design on everyone’s screen to match the tone of the discussion.

**Now you can.** As the host, choose “Business” or “Gamification”. Your choice automatically applies to everyone in the session. If you switch themes, everyone sees the change right away. When participants leave, their own theme returns.

**Your feedback makes arsnova better.** We take all constructive feedback seriously and put your suggestions into practice within a few days.$mden$),
  ('fr', $mdfr$## Vous choisissez le thème pour tout le groupe

L’idée nous vient de la formation pour adultes. Et on comprend bien pourquoi. Quand on aborde un sujet sérieux, on aimerait que les participants voient eux aussi une interface sobre à l’écran.

**C’est désormais possible.** Si vous animez la session, choisissez « Sérieux » ou « Ludique ». Votre choix s’applique automatiquement à tout le groupe. Si vous changez de thème en cours de session, tout le monde le voit aussitôt. En quittant la session, chacun retrouve son thème personnel.

**Vos retours font progresser arsnova.** Nous prenons chaque remarque constructive au sérieux et mettons vos suggestions en pratique en quelques jours.$mdfr$),
  ('es', $mdes$## Tú eliges el tema para todo el grupo

Alguien que trabaja en la educación de adultos nos hizo una sugerencia muy acertada. Cuando tratas un tema serio, quieres que el diseño que ven los participantes en sus pantallas también refleje ese tono.

**Ahora puedes hacerlo.** Si diriges la sesión, elige «Serio» o «Lúdico». Tu elección se aplica automáticamente a todo el grupo. Si cambias de tema durante la sesión, todos verán el cambio al instante. Al salir, cada participante recupera su tema personal.

**Tus comentarios nos ayudan a mejorar arsnova.** Nos tomamos en serio cada comentario constructivo y ponemos en práctica tus sugerencias en pocos días.$mdes$),
  ('it', $mdit$## Scegli tu il tema per tutto il gruppo

Dal mondo della formazione degli adulti ci è arrivata una richiesta che comprendiamo bene. Quando affronti un argomento serio, vuoi che anche chi partecipa veda sullo schermo una grafica sobria.

**Ora è possibile.** Se conduci la sessione, scegli «Serio» o «Giocoso». La tua scelta si applica automaticamente a tutto il gruppo. Se cambi tema durante la sessione, tutti vedono subito il cambiamento. Quando esce dalla sessione, ogni partecipante ritrova il proprio tema.

**I tuoi suggerimenti ci aiutano a migliorare arsnova.** Prendiamo sul serio ogni osservazione costruttiva e mettiamo in pratica le tue proposte nel giro di pochi giorni.$mdit$)
) AS content(locale, markdown);
