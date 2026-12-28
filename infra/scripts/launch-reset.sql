-- The launch reset (COURTAL-252, decisions D14 and D32): clears the players' data and keeps the venue calendar's.
-- launch-reset.sh runs it in one transaction, after a backup. Every table is named below, as kept, trimmed or cleared;
-- LaunchResetTest fails when a table is on none of the lists, so a new table needs a decision here.
--
-- keep: flyway_schema_history
-- Reference data, loaded from the build kit and the places list:
-- keep: badges
-- keep: cities
-- keep: format_positions
-- keep: formats
-- keep: levels
-- keep: places
-- keep: place_data
-- keep: positions
-- keep: sports
-- keep: venue_sports
-- keep: venues
-- The venue calendar (D32):
-- keep: managed_venues
-- keep: managed_courts
-- keep: court_price_rules
-- keep: court_members
-- keep: opening_hours
-- keep: closed_days
-- keep: court_bookings
-- keep: calendar_events
-- keep: court_money
-- keep: court_booking_reminders
-- A person's "no reminders" still holds after the launch:
-- keep: whatsapp_reminders_off
-- keep: venue_admins
-- Accounts: only the venues' admins keep theirs, with their sign-in; everyone else's goes, with what belongs to it.
-- trim: users
-- trim: user_identities
-- trim: password_reset_tokens
-- trim: email_confirmation_tokens

-- Everything the players made, everyone's, the admins' who also play included. Without CASCADE: a new table that
-- points to one of these and is not listed stops the reset, instead of being emptied unseen.
TRUNCATE TABLE
    ai_links,
    court_alerts,
    ai_usage,
    voice_conversations,
    attendance_records,
    blocks,
    bug_reports,
    chat_members,
    chat_messages,
    chats,
    daily_activity,
    feed_cheers,
    feed_items,
    game_changes,
    game_reminders,
    game_series,
    games,
    group_members,
    groups,
    map_loads,
    match_request_matches,
    match_requests,
    membership_availability,
    memberships,
    notification_deliveries,
    notification_settings,
    notifications,
    payment_requests,
    player_levels,
    profile_photos,
    push_subscriptions,
    refresh_tokens,
    replacements,
    reports,
    sport_profiles,
    spot_offer_recipients,
    suspensions,
    user_activity_days,
    user_badges,
    whatsapp_chats,
    whatsapp_link_codes,
    whatsapp_links,
    whatsapp_seen_messages;

-- Accounts that manage no venue, with their sign-ins and links.
DELETE FROM users WHERE id NOT IN (SELECT user_id FROM venue_admins);
