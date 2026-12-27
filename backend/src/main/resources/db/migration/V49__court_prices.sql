-- Prices by hour, day and season (COURTAL-269): what an hour costs at a venue that uses the calendar. A court's own
-- price is used for any time no rule covers.
CREATE TABLE court_price_rules (
    id                 BIGSERIAL PRIMARY KEY,
    venue_id           UUID     NOT NULL REFERENCES managed_venues (id) ON DELETE CASCADE,
    -- price: what an hour costs. extra: added on top, for example for floodlights.
    kind               TEXT     NOT NULL CHECK (kind IN ('price', 'extra')),
    -- The first rule in this order that covers a time counts, one of each kind.
    position           INTEGER  NOT NULL,
    -- Only these courts, or every court when empty.
    court_ids          UUID[]   NOT NULL DEFAULT '{}',
    -- 1 Monday to 7 Sunday.
    weekdays           INTEGER[] NOT NULL CHECK (cardinality(weekdays) >= 1),
    -- Local times in Romania, in minutes from midnight.
    from_minute        INTEGER  NOT NULL CHECK (from_minute BETWEEN 0 AND 1410),
    to_minute          INTEGER  NOT NULL CHECK (to_minute BETWEEN 30 AND 1440),
    -- The first and last day it counts; no limit when null.
    first_day          DATE,
    last_day           DATE,
    per_hour_ron       INTEGER  NOT NULL CHECK (per_hour_ron BETWEEN 0 AND 10000),
    -- What someone with a membership pays an hour; null when it is the same. Only for prices.
    member_per_hour_ron INTEGER CHECK (member_per_hour_ron BETWEEN 0 AND 10000),
    CHECK (to_minute > from_minute),
    CHECK (first_day IS NULL OR last_day IS NULL OR last_day >= first_day),
    CHECK (kind = 'price' OR member_per_hour_ron IS NULL)
);

CREATE INDEX court_price_rules_venue ON court_price_rules (venue_id, position);
