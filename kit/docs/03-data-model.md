# Courtal data model

This is a starting point taken from what the prototype does. Adapt names and types to the chosen backend. Fields marked (open) depend on a decision in `04-open-decisions.md`.

## User
- `id`, `firstName`, `lastName`, `email`, `authProvider` (apple, google, email)
- `city` (default `cluj`)
- `mainSport` (`all` or a sport id)
- `avatarUrl` (optional, the initial is shown when empty)
- `notificationSettings`
- `createdAt`

## SportProfile
One row per user and sport.
- `userId`, `sport`, `level` (beg, int, adv)
- `preferredPosition` (optional)
- `gamesPlayed`, computed or cached

## Sport, Format, Position (static, from `seed.json`)
- `SPORTS[]`: `id`, `en`, `fm[]` formats. Each format has `id`, `t` (EN title), `r` (RO title), and `p`, a list of `[positionId, count]`.
- `POSITIONS{}`: names in EN and RO, singular and plural.
- `DEFAULT_FORMAT{}`: the default format for each sport.

## Venue
- `id`, `name`, `shortName`, `city`, `address`, `lat`, `lng`
- `sports[]`
- `bookingMethod`: online, phone or mixed
- `bookingNote` (for example "Tennis online, football by phone")
- `bookingUrl`, `phone`: to collect and confirm with each venue
- `photoUrls[]`
- `source`: where the data came from, and when it was checked

The seed has 7 venues from the interviews. Their addresses, URLs and phone numbers still need to be collected.

## Game
- `id`, `organizerId`
- `sport`, `format`, `positionsEnabled` (bool, default true when the format has positions)
- `level`
- `city`, `venueId` or `customVenueName`
- `courtStatus`: `have` (court booked) or `later` (players pick a time)
- `startsAt`, `durationMin` (60, 90, 120)
- `seriesId` (null for one-off games)
- `visibility`: `private` (default) or `open`
- `openPositions[]`: the positions shown publicly when `visibility = open`
- `inviteCode` (the `7KQ2` in `courtal.app/g/7KQ2`)
- `status`: scheduled, cancelled, finished
- `priceTotalRon` (optional), `payMethod` (revolut, transfer, cash)
- `createdAt`, `updatedAt`

## GameSeries (recurring games)
- `id`, `organizerId`, `template` (the Game fields above)
- `repeat`: weekly or biweekly
- `weekday`, `time`
- `endsOn` (optional), `paused` (bool)
- **Each occurrence is its own Game.** The rule for carrying over the roster from one occurrence to the next is open.

## Membership
One row per spot taken in a game.
- `gameId`, `userId` (or `guestName` for people who joined from the web invite without an account, open)
- `position` (null when positions are off)
- `role`: organizer or player
- `status`: invited, requested, accepted, declined, removed, left
- `source`: invite_link, public, organiser_added
- `paid` (bool), `paidAt`
- `createdAt`

The prototype's Pending state is `requested`, and You're in is `accepted`.

## MatchRequest (Find a match)
- `id`, `userId`, `sport`, `level`, `city`, `distanceKm` (3, 5, 10)
- `days[]`: dates
- `windows[]` (anytime, morning, midday, afternoon, evening), **or** `hoursByDay{date: [hours]}` when Per day is on
- `status`: open or cancelled. It stays open until the user cancels it.
- `matches[]`: games found, computed
- `createdAt`

## Chat and Message
- **Chat:** `id`, `gameId`, `closesAt` (the game end time), `closed` (bool)
- **ChatMember:** `chatId`, `userId`, `lastReadAt`. Drives the unread badge.
- **Message:** `id`, `chatId`, `userId` (null for system messages), `kind` (text, system), `text`, `createdAt`

## PaymentRequest
- `gameId`, `fromUserId` (organiser), `toUserId`, `amountRon`, `method`
- `status`: sent, paid, reminded
- `sentAt`, `paidAt`

## Badge and Achievement
- **Badge (static):** `id`, `title`, `icon`, `target` (for example 5 for "5 games with new people")
- **UserBadge:** `userId`, `badgeId`, `progress`, `earnedAt`

The current set is in `seed.json` under `BADGES`.

## FeedItem
- `id`, `kind` (event, news, achievement), `sport` (or null)
- `title`, `subtitle`, `url`, `source`, `date`
- `cheers` (count), and a user-to-item table for who cheered

News and events need a real source and a review step before they show up in the app.

## BugReport
- `id`, `userId`, `area` (home, find, organise, games, chat, courts, profile, other)
- `text`, `severity` (0 small thing, 1 annoying, 2 blocks me)
- `screenshotUrl` (optional)
- `device`, `osVersion`, `appVersion`, `screen` (the screen that was open)
- `createdAt`, `status`

## Notifications to plan
- A join request arrives (organiser)
- You were accepted or declined
- A new match fits your open request
- A new message in a game chat
- A payment request, or a reminder
- A game is changed or cancelled
- A recurring game's invite for the next occurrence
