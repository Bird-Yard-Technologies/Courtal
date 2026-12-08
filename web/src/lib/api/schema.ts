// Generated from api/openapi.yaml by `npm run api:generate`. Do not edit by hand.
// The contract is owned by agent A; ask for changes on the Jira story.

export interface paths {
    "/api/v1/version": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Which version of the backend is running
         * @description Public. Used by the clients and by monitoring to see which build answers.
         */
        get: operations["getVersion"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/csrf": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get the CSRF cookie
         * @description Website only. Sets the `XSRF-TOKEN` cookie, readable by JavaScript. Every website request that changes data,
         *     sign-in included, sends its value back in the `X-XSRF-TOKEN` header. Call it once when the website loads.
         */
        get: operations["getCsrfToken"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/sign-up": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Create an account with email and password
         * @description Creates the account and signs the person in. There is no "About you" step (decision D3):
         *     - the first name starts as the part of the email before "@", and can be changed with `PATCH /api/v1/me`;
         *     - sports and level are set later, in Profile.
         *
         *     The language comes from `language`, or else from `Accept-Language` (Romanian if it is Romanian, otherwise English).
         */
        post: operations["signUp"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/sign-in": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Sign in with email and password */
        post: operations["signIn"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/google": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Sign in or sign up with Google
         * @description Send the ID token from Google's sign-in button.
         *     - If its verified email matches an account, that account is linked and signed in.
         *     - Otherwise a new account is created with the name from Google, and `newUser` is true.
         */
        post: operations["signInWithGoogle"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/apple": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Sign in or sign up with Apple
         * @description Send the identity token from Sign in with Apple. Apple sends the person's name only the first time, outside
         *     the token, so pass `firstName` and `lastName` when you have them. The email may be a private relay address.
         */
        post: operations["signInWithApple"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/refresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Get a new access token
         * @description Exchanges the refresh token for a new access token and a new refresh token. The old refresh token stops
         *     working; using it again signs that session out everywhere.
         *     - Website: the refresh token is the `courtal_refresh` cookie, and no body is needed.
         *     - Apps: send `refreshToken` in the body.
         */
        post: operations["refreshSession"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/sign-out": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Sign out this session
         * @description Revokes the refresh token and clears the website's cookies. Apps send their `refreshToken` in the body.
         *     Signing out twice is fine.
         */
        post: operations["signOut"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/password-reset": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Send a password reset link
         * @description Always answers the same, whether or not the email has an account, so nobody can find out which emails are
         *     registered. If it is an email-and-password account, a single-use link valid for 1 hour is emailed, in the
         *     account's language. The link opens the website at `/reset-password?token=...`; that page sends the token to
         *     `/api/v1/auth/password-reset/confirm`.
         */
        post: operations["requestPasswordReset"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/password-reset/confirm": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Set a new password with the link from the email
         * @description The token is the one in the emailed link. It works once. Every other session of the account is signed out.
         */
        post: operations["confirmPasswordReset"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The signed-in user */
        get: operations["getMe"];
        put?: never;
        post?: never;
        /**
         * Delete my account
         * @description Deletes the account and its personal data, and signs out every session. It cannot be undone, so the client
         *     asks the person first and then sends `confirm=true`. In games, the person's name is replaced by "Former player".
         */
        delete: operations["deleteMe"];
        options?: never;
        head?: never;
        /**
         * Change name, city, main sport, language or avatar
         * @description Send only the fields to change. The website keeps `language` in step with the browser language (decision D4).
         *     To clear `lastName` or `avatarUrl`, send an empty string; `null` is not accepted, because it cannot be told
         *     apart from a field that was left out.
         */
        patch: operations["updateMe"];
        trace?: never;
    };
    "/api/v1/me/sports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Set the sports I play, with my level and position
         * @description Replaces the whole list. Level and position are optional (decision D3): the player assesses their own level in
         *     Profile, whenever they want. Sport, level and position ids come from the reference data (`kit/data/seed.json`).
         */
        put: operations["setMySports"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Organise a game
         * @description Creates the game from the Organise form. The organiser takes the first spot. Rules:
         *     - the venue must host the sport (or use `customVenueName`);
         *     - `startTime` is 06:00 to 23:30 in 30-minute steps, `lengthMinutes` is 60, 90 or 120;
         *     - `positionsEnabled` only for formats with named positions; when off, every spot is generic;
         *     - with `court: find_later`, `day` and `startTime` are replaced by `candidateDays` and `timeWindowIds`;
         *     - `openToEveryone` publishes only the `publicPositionIds` that still have free spots;
         *     - `linkJoin` says how people with the invite link join: straight away or after the organiser's approval (D2).
         */
        post: operations["createGame"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        /**
         * A game, as its organiser sees it
         * @description Organiser only. Players see games through the endpoints of the Games tab (E4).
         */
        get: operations["getGame"];
        /**
         * Edit a game
         * @description The same fields and rules as creating it. Players already in keep their spots; a change that would leave a
         *     player without a spot (fewer spots of their position) is refused. Changes are recorded so players can be told
         *     about them once notifications exist.
         */
        put: operations["updateGame"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cancel a game
         * @description The game leaves every list, its invite link says it is cancelled, and its players will be told.
         */
        post: operations["cancelGame"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/invite-message": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        /**
         * The ready-made invite message
         * @description The message the organiser pastes into WhatsApp, built from `INVITE_TEMPLATES` in the seed, with the open spots
         *     as they are now. The Share sheet shows Romanian first, as the prototype does.
         */
        get: operations["getInviteMessage"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/played-with": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * People I played with
         * @description For "Invite people you played with": up to 12 people from the user's past games, most recent and most frequent
         *     first. First name and initial only. Empty for new users; the website then hides the section.
         */
        get: operations["listPlayedWith"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/public/invites/{code}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /**
                 * @description The code at the end of the invite link, for example `7KQ2` in `courtal.app/g/7KQ2`. Case does not matter, because
                 *     people type links by hand.
                 */
                code: components["parameters"]["InviteCode"];
            };
            cookie?: never;
        };
        /**
         * The invite page's data
         * @description What the person who opens `courtal.app/g/{code}` may see: first names and open spots, never contact details or
         *     last names. Works without an account. When the request is signed in, `myStatus` says whether the viewer is
         *     already in.
         */
        get: operations["getInvite"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/public/invites/{code}/calendar.ics": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /**
                 * @description The code at the end of the invite link, for example `7KQ2` in `courtal.app/g/7KQ2`. Case does not matter, because
                 *     people type links by hand.
                 */
                code: components["parameters"]["InviteCode"];
            };
            cookie?: never;
        };
        /**
         * The game as a calendar file
         * @description An `.ics` file for "Add to calendar": title, start and end in `Europe/Bucharest`, the venue as location and the
         *     invite link. Adding it twice updates the same event; a cancelled game's file marks the event cancelled. Not
         *     available for "Find one later" games until the time is set. The title is in the browser's language.
         */
        get: operations["getInviteCalendar"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/invites/{code}/join": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /**
                 * @description The code at the end of the invite link, for example `7KQ2` in `courtal.app/g/7KQ2`. Case does not matter, because
                 *     people type links by hand.
                 */
                code: components["parameters"]["InviteCode"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Take a spot from the invite link
         * @description Needs an account (D2): a signed-out visitor signs up or signs in first, then comes back to the invite page.
         *     - With `linkJoin: instant`, the person is in straight away (`status: accepted`).
         *     - With `linkJoin: approval`, it is a request the organiser accepts or declines (`status: requested`).
         *
         *     For "Find one later" games, send the days and time windows the person can play instead of a position.
         */
        post: operations["joinFromInvite"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/open-games": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Open games near me
         * @description For Home's "Open games near you" and the Games tab. Only games whose organiser turned on "Open to everyone",
         *     scheduled, in the future, with at least one public position that still has a free spot. Games the user
         *     organises are left out; they show as "Organised by you" from `/api/v1/me/games`. Sorted by start time.
         */
        get: operations["listOpenGames"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/detail": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        /**
         * The game sheet
         * @description The game as a player sees it: hero data, info, open positions, the organiser and the players with their level,
         *     games played and position, and my status. The organiser also gets the requests waiting, and each player's
         *     `membershipId` for removing them. Visible to the game's players and requesters, to its organiser, and to
         *     anyone signed in when the game is open to everyone. To others it does not exist.
         */
        get: operations["getGameDetail"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/join-requests": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Ask to join an open game
         * @description From the public list: always a request the organiser accepts or declines, never an instant join. Only for
         *     public positions with a free spot, once per game. (Friends with the invite link use `/api/v1/invites/{code}/join`.)
         */
        post: operations["askToJoin"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/my-spot": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Cancel my request, or leave the game
         * @description A pending request is cancelled; an accepted player leaves, and their spot opens again. The organiser cannot
         *     leave their own game; they cancel it instead.
         */
        delete: operations["leaveGame"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/members/{membershipId}/{action}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
                membershipId: string;
                /** @description `accept` or `decline` a request, or `remove` a player (the organiser cannot be removed). */
                action: components["schemas"]["MemberAction"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Accept, decline or remove
         * @description Organiser only. Accepting fails cleanly if the position filled up in the meantime.
         */
        post: operations["actOnMember"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/games": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My games
         * @description The games I joined (pending or accepted) or organised. Upcoming games first, soonest first; with `when=past`,
         *     the most recent first.
         */
        get: operations["listMyGames"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/players/{userId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                userId: string;
            };
            cookie?: never;
        };
        /**
         * A player's public profile
         * @description The sheet that opens when you tap a player: initial, first name, level in the sport, games played and preferred
         *     position. Never contact details or the last name.
         */
        get: operations["getPlayerProfile"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** @enum {string} */
        MemberAction: "accept" | "decline" | "remove";
        /**
         * @description My place in a game.
         * @enum {string}
         */
        MyGameStatus: "organiser" | "accepted" | "requested";
        PublicPosition: {
            /** @description `null` when positions are off: every spot is public. */
            positionId: string | null;
            open: number;
        };
        /** @description A card in "Open games near you" and on the Games tab. */
        OpenGame: {
            /** Format: uuid */
            id: string;
            /** @description In the user's language. */
            title: string;
            sportId: string;
            formatId: string;
            venue: components["schemas"]["Venue"];
            /** Format: date-time */
            startsAt: string;
            lengthMinutes: number;
            levelId: components["schemas"]["LevelId"];
            filled: number;
            total: number;
            /** @description The positions strangers may ask for, with how many are left. Only ones with a free spot. */
            publicPositions: components["schemas"]["PublicPosition"][];
            organiserFirstName: string;
            /** @description `null` when I have not asked or joined. */
            myStatus: components["schemas"]["MyGameStatus"] | null;
        };
        OpenGamesPage: {
            items: components["schemas"]["OpenGame"][];
            nextCursor: string | null;
        };
        /** @description A player on the game sheet. First name only, never contact details. */
        PlayerSummary: {
            /**
             * Format: uuid
             * @description Organiser view only, for Remove.
             */
            membershipId?: string | null;
            /**
             * Format: uuid
             * @description `null` for a friend added by name.
             */
            userId: string | null;
            firstName: string;
            initial: string;
            /** @description Level in the game's sport. `null` when not set (D3) or for a guest. */
            levelId: components["schemas"]["LevelId"] | null;
            gamesPlayed: number;
            positionId: string | null;
            organiser: boolean;
            guest: boolean;
        };
        /** @description Someone waiting for the organiser's answer. */
        JoinRequest: {
            /** Format: uuid */
            membershipId: string;
            player: components["schemas"]["PlayerSummary"];
            positionId: string | null;
            /** Format: date-time */
            requestedAt: string;
            /**
             * @description `invite_link` (a friend, D2) or `public_list` (from open games).
             * @enum {string}
             */
            source: "invite_link" | "public_list";
            /** @description True when the position filled up; the organiser sheet then offers no Accept. */
            positionFull?: boolean;
        };
        /** @description The game sheet. `requests` and `openToEveryone` are only filled for the organiser. */
        GameDetail: {
            /** Format: uuid */
            id: string;
            /** @description The invite code, for sharing. */
            code: string;
            status: components["schemas"]["GameStatus"];
            title: string;
            sportId: string;
            formatId: string;
            positionsEnabled: boolean;
            levelId: components["schemas"]["LevelId"];
            venue: components["schemas"]["Venue"];
            court: components["schemas"]["CourtStatus"];
            /** Format: date-time */
            startsAt: string | null;
            /** Format: date-time */
            endsAt: string | null;
            lengthMinutes: number;
            spotsOpen: number;
            openPositions: components["schemas"]["OpenPosition"][];
            organiser: components["schemas"]["PlayerSummary"];
            /** @description Accepted players, organiser included. */
            players: components["schemas"]["PlayerSummary"][];
            myStatus: components["schemas"]["MyGameStatus"] | null;
            /** @description Organiser view only, for the "Private" or "Open to everyone" label. */
            openToEveryone?: boolean | null;
            /** @description Organiser view only. */
            requests?: components["schemas"]["JoinRequest"][] | null;
        };
        AskToJoinRequest: {
            /** @description A public position with a free spot; `null` when the game has no positions. */
            positionId?: string | null;
        };
        MyGame: {
            /** Format: uuid */
            id: string;
            title: string;
            sportId: string;
            venue: components["schemas"]["Venue"];
            /** Format: date-time */
            startsAt: string | null;
            status: components["schemas"]["GameStatus"];
            myStatus: components["schemas"]["MyGameStatus"];
            organiserFirstName: string;
            filled: number;
            total: number;
            /** @description For games I organise; 0 otherwise. */
            waitingRequests: number;
        };
        MyGamesPage: {
            items: components["schemas"]["MyGame"][];
            nextCursor: string | null;
        };
        PlayerProfile: {
            /** Format: uuid */
            userId: string;
            firstName: string;
            initial: string;
            sportId: string;
            levelId: components["schemas"]["LevelId"] | null;
            /** @description Finished games in this sport. */
            gamesPlayed: number;
            preferredPositionId: string | null;
        };
        /**
         * @description `have`: "I have a court", with a day and start time. `find_later`: "Find one later", with candidate days and time windows.
         * @enum {string}
         */
        CourtStatus: "have" | "find_later";
        /**
         * @description Stored now; the series of games is created by the repeating games feature (E10).
         * @enum {string}
         */
        Repeat: "once" | "weekly" | "biweekly";
        /**
         * @description How people with the invite link join (D2): `instant` straight away, `approval` after the organiser accepts.
         * @enum {string}
         */
        LinkJoin: "instant" | "approval";
        /** @enum {string} */
        GameStatus: "scheduled" | "cancelled" | "finished";
        /**
         * @description A time window from the reference data.
         * @enum {string}
         */
        TimeWindowId: "anytime" | "morning" | "midday" | "afternoon" | "evening";
        /** @description A person the organiser puts into a spot, by name or as someone they played with. Exactly one of `name` and `userId`. */
        NamedSpot: {
            /** @description The position; `null` when positions are off. */
            positionId?: string | null;
            /** @description A friend without an account, by first name. */
            name?: string;
            /**
             * Format: uuid
             * @description Someone from "people you played with".
             */
            userId?: string;
        };
        /** @description The Organise form. Creating and editing a game send the same fields. */
        GameInput: {
            sportId: string;
            /** @description A format of the sport, for example `6v6`. */
            formatId: string;
            /** @description "Play with positions". Only for formats with named positions. */
            positionsEnabled: boolean;
            levelId: components["schemas"]["LevelId"];
            cityId: string;
            /** @description A venue from the reference data that hosts the sport. Either this or `customVenueName`. */
            venueId?: string | null;
            /** @description A place the organiser typed. Either this or `venueId`. */
            customVenueName?: string | null;
            court: components["schemas"]["CourtStatus"];
            /**
             * Format: date
             * @description `court: have` only. Today or one of the next 6 days, in Europe/Bucharest.
             */
            day?: string | null;
            /** @description `court: have` only. 06:00 to 23:30, in 30-minute steps, Europe/Bucharest time. */
            startTime?: string | null;
            /** @description `court: find_later` only. The days the game could be on. */
            candidateDays?: string[];
            /** @description `court: find_later` only. The parts of the day it could be in. */
            timeWindowIds?: components["schemas"]["TimeWindowId"][];
            /** @enum {integer} */
            lengthMinutes: 60 | 90 | 120;
            repeat: components["schemas"]["Repeat"];
            /** @description "Open to everyone". Off by default: only people with the invite link can join. */
            openToEveryone: boolean;
            /** @description With `openToEveryone`, the positions strangers may ask for. Empty when positions are off and the game is open to everyone means every spot. */
            publicPositionIds: string[];
            linkJoin: components["schemas"]["LinkJoin"];
            /** @description The organiser's own position. `null` takes the first one. */
            organiserPositionId?: string | null;
            /** @description People the organiser already counts in, besides themselves. */
            namedPlayers: components["schemas"]["NamedSpot"][];
        };
        /** @description Someone holding a spot. First name only; never contact details or last names. */
        RosterPlayer: {
            /**
             * Format: uuid
             * @description `null` for a friend the organiser added by name.
             */
            userId?: string | null;
            firstName: string;
            initial: string;
            organiser: boolean;
            /** @description Added by name, without an account. */
            guest: boolean;
        };
        /** @description One row of the roster, "filled of total". */
        RosterPosition: {
            /** @description `null` when positions are off: one row with every spot. */
            positionId: string | null;
            total: number;
            filled: number;
            players: components["schemas"]["RosterPlayer"][];
        };
        Venue: {
            /** @description `null` for a place the organiser typed. */
            id?: string | null;
            name: string;
        };
        /** @description A game as its organiser sees it. */
        Game: {
            /** Format: uuid */
            id: string;
            code: string;
            /** Format: uri */
            inviteLink: string;
            status: components["schemas"]["GameStatus"];
            /** @description The format's title in the user's language, for example "Football 6v6" or "Fotbal 6v6". */
            title: string;
            sportId: string;
            formatId: string;
            positionsEnabled: boolean;
            levelId: components["schemas"]["LevelId"];
            cityId: string;
            venue: components["schemas"]["Venue"];
            court: components["schemas"]["CourtStatus"];
            /**
             * Format: date-time
             * @description `null` for "Find one later" games until the time is set.
             */
            startsAt: string | null;
            /** Format: date-time */
            endsAt: string | null;
            candidateDays: string[];
            timeWindowIds: components["schemas"]["TimeWindowId"][];
            lengthMinutes: number;
            repeat: components["schemas"]["Repeat"];
            openToEveryone: boolean;
            publicPositionIds: string[];
            linkJoin: components["schemas"]["LinkJoin"];
            roster: components["schemas"]["RosterPosition"][];
            spotsOpen: number;
            /** Format: date-time */
            createdAt: string;
        };
        InviteMessage: {
            language: components["schemas"]["Language"];
            /** @description Ready to paste. Lines are separated by "\n". */
            text: string;
            /** Format: uri */
            link: string;
        };
        PlayedWith: {
            /** Format: uuid */
            userId: string;
            firstName: string;
            initial: string;
        };
        OpenPosition: {
            /** @description `null` when positions are off. */
            positionId: string | null;
            open: number;
        };
        InvitePlayer: {
            firstName: string;
            positionId: string | null;
        };
        /**
         * @description The signed-in viewer's place in the game.
         * @enum {string}
         */
        MyInviteStatus: "organiser" | "accepted" | "requested";
        /** @description What anyone with the link may see. First names and open spots only. */
        PublicInvite: {
            code: string;
            status: components["schemas"]["GameStatus"];
            /** @description In the viewer's language (`Accept-Language`, D4). */
            title: string;
            sportId: string;
            formatId: string;
            organiserFirstName: string;
            venueName: string;
            levelId: components["schemas"]["LevelId"];
            court: components["schemas"]["CourtStatus"];
            /** Format: date-time */
            startsAt: string | null;
            lengthMinutes: number;
            candidateDays: string[];
            timeWindowIds: components["schemas"]["TimeWindowId"][];
            positionsEnabled: boolean;
            linkJoin: components["schemas"]["LinkJoin"];
            openPositions: components["schemas"]["OpenPosition"][];
            /** @description The people already in, by first name. */
            players: components["schemas"]["InvitePlayer"][];
            /** @description `null` when signed out or not in the game. */
            myStatus: components["schemas"]["MyInviteStatus"] | null;
        };
        JoinInviteRequest: {
            /** @description The spot's position. `null` when positions are off or for "Find one later" games. */
            positionId?: string | null;
            /** @description "Find one later" games: the days the person can play. */
            availableDays?: string[];
            availableTimeWindowIds?: components["schemas"]["TimeWindowId"][];
        };
        /** @enum {string} */
        JoinStatus: "accepted" | "requested";
        JoinResult: {
            /** Format: uuid */
            gameId: string;
            status: components["schemas"]["JoinStatus"];
            positionId: string | null;
        };
        /**
         * @description A level from the reference data. `beg` beginner, `int` intermediate, `adv` advanced.
         * @enum {string}
         */
        LevelId: "beg" | "int" | "adv";
        /**
         * @description The person's language for the app, emails and notifications (decision D4).
         * @enum {string}
         */
        Language: "ro" | "en";
        /** @enum {string} */
        SignInMethod: "email" | "google" | "apple";
        /**
         * @description The signed-in user, as only they see themselves. Other players' emails, phone numbers and last names never
         *     appear in any schema.
         */
        Me: {
            /** Format: uuid */
            id: string;
            /**
             * Format: email
             * @description The user's own email. Never shown to other players.
             */
            email: string;
            /** @description Starts as the name from Google or Apple, or the part of the email before "@" (decision D3). */
            firstName: string;
            /** @description Never shown to other players. */
            lastName: string | null;
            /** @description A city id from the reference data. New accounts start in `cluj`. */
            cityId: string;
            /** @description `all`, or a sport id. Filters Home and preselects the sport in Find a match and Organise. */
            mainSport: string;
            language: components["schemas"]["Language"];
            /** Format: uri */
            avatarUrl: string | null;
            /** @description The sports the user plays. Empty until they add one in Profile. */
            sports: components["schemas"]["MySport"][];
            /** @description How this account can sign in. */
            signInMethods: components["schemas"]["SignInMethod"][];
            /** Format: date-time */
            createdAt: string;
        };
        MySport: {
            /** @description A sport id from the reference data. */
            sportId: string;
            /** @description The player's own assessment. `null` until they set it (decision D3). */
            levelId: components["schemas"]["LevelId"] | null;
            /** @description A position id from the reference data that the sport uses, or `null`. */
            preferredPositionId: string | null;
        };
        /**
         * @description A signed-in session. With `Courtal-Session: body`, it carries the tokens; with the default `cookie`, the tokens
         *     are in httpOnly cookies and `accessToken`, `refreshToken` and `refreshTokenExpiresAt` are `null`.
         */
        Session: {
            user: components["schemas"]["Me"];
            /** @description True when this request created the account. The website then lands the person on Home. */
            newUser: boolean;
            /** @description Body delivery only. Send it as `Authorization: Bearer ...`. Valid for about 15 minutes. */
            accessToken?: string | null;
            /** Format: date-time */
            accessTokenExpiresAt: string;
            /** @description Body delivery only. Exchange it at `/api/v1/auth/refresh`. Works once. */
            refreshToken?: string | null;
            /** Format: date-time */
            refreshTokenExpiresAt?: string | null;
        };
        SignUpRequest: {
            /** Format: email */
            email: string;
            /** @description At least 10 characters. Common passwords are refused. */
            password: string;
            language?: components["schemas"]["Language"];
        };
        SignInRequest: {
            /** Format: email */
            email: string;
            password: string;
        };
        GoogleSignInRequest: {
            /** @description The ID token (a JWT) from Google's sign-in button. */
            idToken: string;
        };
        AppleSignInRequest: {
            /** @description The identity token (a JWT) from Sign in with Apple. */
            identityToken: string;
            /** @description Only the first time; Apple does not send the name again. */
            firstName?: string;
            lastName?: string;
        };
        RefreshRequest: {
            /** @description Apps only. The website's refresh token travels in the `courtal_refresh` cookie. */
            refreshToken?: string;
        };
        PasswordResetRequest: {
            /** Format: email */
            email: string;
        };
        PasswordResetConfirmRequest: {
            /** @description The token from the emailed link. */
            token: string;
            newPassword: string;
        };
        /** @description Only the fields sent are changed. */
        UpdateMeRequest: {
            firstName?: string;
            /** @description An empty string clears it. */
            lastName?: string;
            cityId?: string;
            /** @description `all`, or a sport id. */
            mainSport?: string;
            language?: components["schemas"]["Language"];
            /** @description An https URL, or an empty string to clear it. */
            avatarUrl?: string;
        };
        SetMySportsRequest: {
            /** @description The full list. A sport may appear once. */
            sports: components["schemas"]["MySport"][];
        };
        Version: {
            /** @description The application name. */
            name: string;
            /** @description The build version. */
            version: string;
            /**
             * Format: date-time
             * @description When this build was made, in UTC.
             */
            builtAt?: string | null;
        };
        /** @description An error, as problem+json (RFC 9457). */
        Problem: {
            /**
             * Format: uri
             * @description Identifies the kind of problem, for example `https://courtal.app/problems/validation`.
             */
            type: string;
            /** @description A short, human-readable summary of the kind of problem. */
            title: string;
            /**
             * Format: int32
             * @description The HTTP status code.
             */
            status: number;
            /** @description A human-readable explanation of this occurrence. */
            detail?: string;
            /** @description The request path that produced the problem. */
            instance?: string;
            /** @description Present for validation problems. One entry per invalid field. */
            errors?: components["schemas"]["FieldError"][];
        };
        FieldError: {
            /** @description The invalid field, as named in the request (for example `name` or `positions[0].count`). */
            field: string;
            /** @description A short sentence saying what is wrong, ready to show next to the field. */
            message: string;
        };
    };
    responses: {
        /** @description No such game, or the user is not its organiser. */
        GameNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/game-not-found",
                 *       "title": "Game not found",
                 *       "status": 404,
                 *       "detail": "This game does not exist or is not yours."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description No game has this invite code. */
        InviteNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/invite-not-found",
                 *       "title": "Invite not found",
                 *       "status": 404,
                 *       "detail": "This link does not lead to a game. Check it with the person who sent it."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description The change would push a player out of their spot. */
        GameConflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/spot-taken",
                 *       "title": "Spot taken",
                 *       "status": 409,
                 *       "detail": "2 defenders are already in. Keep at least 2 defender spots."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /**
         * @description Joining is not possible now. `type` says why: `position-full`, `game-full`, `game-cancelled`, `game-past`
         *     or `already-joined`.
         */
        JoinConflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/position-full",
                 *       "title": "Position full",
                 *       "status": 409,
                 *       "detail": "The last defender spot was just taken. Pick another position."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description The account is created and the person is signed in. */
        SessionCreated: {
            headers: {
                /** @description With cookie delivery, `courtal_session` and `courtal_refresh` (httpOnly, Secure, SameSite=Lax). */
                "Set-Cookie"?: string;
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Session"];
            };
        };
        /** @description Signed in. */
        SessionOk: {
            headers: {
                /** @description With cookie delivery, `courtal_session` and `courtal_refresh` (httpOnly, Secure, SameSite=Lax). */
                "Set-Cookie"?: string;
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Session"];
            };
        };
        /** @description The email and password do not match an account. The answer is the same for an unknown email. */
        InvalidCredentials: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/invalid-credentials",
                 *       "title": "Wrong email or password",
                 *       "status": 401,
                 *       "detail": "Check your email and password and try again."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description The token is invalid, expired or already used. */
        InvalidToken: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/invalid-token",
                 *       "title": "Invalid or expired token",
                 *       "status": 401,
                 *       "detail": "Sign in again."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description Too many attempts. Try again later. */
        TooManyRequests: {
            headers: {
                /** @description Seconds to wait. */
                "Retry-After"?: number;
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/too-many-requests",
                 *       "title": "Too many attempts",
                 *       "status": 429,
                 *       "detail": "Wait a minute and try again."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description The request is not valid. `errors` lists every invalid field. */
        ValidationError: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/validation",
                 *       "title": "Some fields are not valid",
                 *       "status": 400,
                 *       "detail": "Check the fields listed in errors.",
                 *       "errors": [
                 *         {
                 *           "field": "name",
                 *           "message": "Enter a name."
                 *         }
                 *       ]
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description The request needs a signed-in user. */
        Unauthorized: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/unauthorized",
                 *       "title": "Unauthorized",
                 *       "status": 401,
                 *       "detail": "Sign in to continue."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description The signed-in user may not do this. */
        Forbidden: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/forbidden",
                 *       "title": "Forbidden",
                 *       "status": 403,
                 *       "detail": "Only the organiser can do this."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description Nothing exists at this address, or the user may not see it. */
        NotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/not-found",
                 *       "title": "Not Found",
                 *       "status": 404,
                 *       "detail": "Nothing exists at this address."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description The request conflicts with the current state, for example the last spot was just taken. */
        Conflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/conflict",
                 *       "title": "Conflict",
                 *       "status": 409,
                 *       "detail": "This spot was just taken."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description Something went wrong on the server. */
        InternalError: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/internal",
                 *       "title": "Something went wrong",
                 *       "status": 500,
                 *       "detail": "Try again in a moment."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
    };
    parameters: {
        GameId: string;
        /**
         * @description The code at the end of the invite link, for example `7KQ2` in `courtal.app/g/7KQ2`. Case does not matter, because
         *     people type links by hand.
         */
        InviteCode: string;
        /**
         * @description How the session comes back.
         *     - `cookie` (default, the website): as httpOnly cookies, `courtal_session` (access) and `courtal_refresh`.
         *       The response body has no tokens.
         *     - `body` (the mobile apps): in the response body, as `accessToken` and `refreshToken`, for the
         *       `Authorization: Bearer` header. Apps send `body` on every `/api/v1/auth` call; such calls need no CSRF token,
         *       because they carry no cookies.
         */
        SessionDelivery: "cookie" | "body";
        /** @description The `nextCursor` from the previous page. Leave it out for the first page. Opaque; never build one. */
        Cursor: string;
        /** @description How many items to return. */
        Limit: number;
    };
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    getVersion: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The running version. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "name": "courtal-backend",
                     *       "version": "0.0.1-SNAPSHOT",
                     *       "builtAt": "2026-12-08T09:30:00Z"
                     *     }
                     */
                    "application/json": components["schemas"]["Version"];
                };
            };
            500: components["responses"]["InternalError"];
        };
    };
    getCsrfToken: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The `XSRF-TOKEN` cookie is set. */
            204: {
                headers: {
                    /** @description `XSRF-TOKEN=...; Path=/; Secure; SameSite=Lax` */
                    "Set-Cookie"?: string;
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    signUp: {
        parameters: {
            query?: never;
            header?: {
                /**
                 * @description How the session comes back.
                 *     - `cookie` (default, the website): as httpOnly cookies, `courtal_session` (access) and `courtal_refresh`.
                 *       The response body has no tokens.
                 *     - `body` (the mobile apps): in the response body, as `accessToken` and `refreshToken`, for the
                 *       `Authorization: Bearer` header. Apps send `body` on every `/api/v1/auth` call; such calls need no CSRF token,
                 *       because they carry no cookies.
                 */
                "Courtal-Session"?: components["parameters"]["SessionDelivery"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "email": "andrei.pop@example.com",
                 *       "password": "correct-horse-battery",
                 *       "language": "ro"
                 *     }
                 */
                "application/json": components["schemas"]["SignUpRequest"];
            };
        };
        responses: {
            201: components["responses"]["SessionCreated"];
            400: components["responses"]["ValidationError"];
            /** @description An account with this email already exists. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/email-taken",
                     *       "title": "Email already used",
                     *       "status": 409,
                     *       "detail": "An account with this email already exists. Sign in instead."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
        };
    };
    signIn: {
        parameters: {
            query?: never;
            header?: {
                /**
                 * @description How the session comes back.
                 *     - `cookie` (default, the website): as httpOnly cookies, `courtal_session` (access) and `courtal_refresh`.
                 *       The response body has no tokens.
                 *     - `body` (the mobile apps): in the response body, as `accessToken` and `refreshToken`, for the
                 *       `Authorization: Bearer` header. Apps send `body` on every `/api/v1/auth` call; such calls need no CSRF token,
                 *       because they carry no cookies.
                 */
                "Courtal-Session"?: components["parameters"]["SessionDelivery"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "email": "andrei.pop@example.com",
                 *       "password": "correct-horse-battery"
                 *     }
                 */
                "application/json": components["schemas"]["SignInRequest"];
            };
        };
        responses: {
            200: components["responses"]["SessionOk"];
            400: components["responses"]["ValidationError"];
            401: components["responses"]["InvalidCredentials"];
            429: components["responses"]["TooManyRequests"];
        };
    };
    signInWithGoogle: {
        parameters: {
            query?: never;
            header?: {
                /**
                 * @description How the session comes back.
                 *     - `cookie` (default, the website): as httpOnly cookies, `courtal_session` (access) and `courtal_refresh`.
                 *       The response body has no tokens.
                 *     - `body` (the mobile apps): in the response body, as `accessToken` and `refreshToken`, for the
                 *       `Authorization: Bearer` header. Apps send `body` on every `/api/v1/auth` call; such calls need no CSRF token,
                 *       because they carry no cookies.
                 */
                "Courtal-Session"?: components["parameters"]["SessionDelivery"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "idToken": "eyJhbGciOiJSUzI1NiIsImtpZCI6Ij..."
                 *     }
                 */
                "application/json": components["schemas"]["GoogleSignInRequest"];
            };
        };
        responses: {
            200: components["responses"]["SessionOk"];
            400: components["responses"]["ValidationError"];
            401: components["responses"]["InvalidToken"];
            429: components["responses"]["TooManyRequests"];
        };
    };
    signInWithApple: {
        parameters: {
            query?: never;
            header?: {
                /**
                 * @description How the session comes back.
                 *     - `cookie` (default, the website): as httpOnly cookies, `courtal_session` (access) and `courtal_refresh`.
                 *       The response body has no tokens.
                 *     - `body` (the mobile apps): in the response body, as `accessToken` and `refreshToken`, for the
                 *       `Authorization: Bearer` header. Apps send `body` on every `/api/v1/auth` call; such calls need no CSRF token,
                 *       because they carry no cookies.
                 */
                "Courtal-Session"?: components["parameters"]["SessionDelivery"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "identityToken": "eyJraWQiOiJXNldjT0tCIiwiYWxnIjoiUlMyNTYifQ...",
                 *       "firstName": "Ioana"
                 *     }
                 */
                "application/json": components["schemas"]["AppleSignInRequest"];
            };
        };
        responses: {
            200: components["responses"]["SessionOk"];
            400: components["responses"]["ValidationError"];
            401: components["responses"]["InvalidToken"];
            429: components["responses"]["TooManyRequests"];
        };
    };
    refreshSession: {
        parameters: {
            query?: never;
            header?: {
                /**
                 * @description How the session comes back.
                 *     - `cookie` (default, the website): as httpOnly cookies, `courtal_session` (access) and `courtal_refresh`.
                 *       The response body has no tokens.
                 *     - `body` (the mobile apps): in the response body, as `accessToken` and `refreshToken`, for the
                 *       `Authorization: Bearer` header. Apps send `body` on every `/api/v1/auth` call; such calls need no CSRF token,
                 *       because they carry no cookies.
                 */
                "Courtal-Session"?: components["parameters"]["SessionDelivery"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: {
            content: {
                /**
                 * @example {
                 *       "refreshToken": "rt_1c9f0a7e3b2d4f6a8c0e2b4d6f8a0c2e"
                 *     }
                 */
                "application/json": components["schemas"]["RefreshRequest"];
            };
        };
        responses: {
            200: components["responses"]["SessionOk"];
            401: components["responses"]["InvalidToken"];
        };
    };
    signOut: {
        parameters: {
            query?: never;
            header?: {
                /**
                 * @description How the session comes back.
                 *     - `cookie` (default, the website): as httpOnly cookies, `courtal_session` (access) and `courtal_refresh`.
                 *       The response body has no tokens.
                 *     - `body` (the mobile apps): in the response body, as `accessToken` and `refreshToken`, for the
                 *       `Authorization: Bearer` header. Apps send `body` on every `/api/v1/auth` call; such calls need no CSRF token,
                 *       because they carry no cookies.
                 */
                "Courtal-Session"?: components["parameters"]["SessionDelivery"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["RefreshRequest"];
            };
        };
        responses: {
            /** @description Signed out. The website's session cookies are cleared. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    requestPasswordReset: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "email": "andrei.pop@example.com"
                 *     }
                 */
                "application/json": components["schemas"]["PasswordResetRequest"];
            };
        };
        responses: {
            /** @description If this email has an account, a link is on its way. */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: components["responses"]["ValidationError"];
            429: components["responses"]["TooManyRequests"];
        };
    };
    confirmPasswordReset: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "token": "pr_9b2e7c1d4a6f8e0b2c4d6e8f0a2b4c6d",
                 *       "newPassword": "a-new-long-password"
                 *     }
                 */
                "application/json": components["schemas"]["PasswordResetConfirmRequest"];
            };
        };
        responses: {
            /** @description The password is changed. Sign in with the new one. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["InvalidToken"];
        };
    };
    getMe: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The signed-in user. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Me"];
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    deleteMe: {
        parameters: {
            query: {
                /** @description Must be `true`. Guards against deleting by accident. */
                confirm: true;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The account is deleted and the session cookies are cleared. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    updateMe: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "firstName": "Andrei",
                 *       "mainSport": "football"
                 *     }
                 */
                "application/json": components["schemas"]["UpdateMeRequest"];
            };
        };
        responses: {
            /** @description The updated user. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Me"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    setMySports: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "sports": [
                 *         {
                 *           "sportId": "football",
                 *           "levelId": "int",
                 *           "preferredPositionId": "def"
                 *         },
                 *         {
                 *           "sportId": "padel",
                 *           "levelId": null,
                 *           "preferredPositionId": null
                 *         }
                 *       ]
                 *     }
                 */
                "application/json": components["schemas"]["SetMySportsRequest"];
            };
        };
        responses: {
            /** @description The updated user, with the new list of sports. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Me"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    createGame: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GameInput"];
            };
        };
        responses: {
            /** @description The game, as its organiser sees it. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Game"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    getGame: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The game with its roster. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Game"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
        };
    };
    updateGame: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GameInput"];
            };
        };
        responses: {
            /** @description The updated game. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Game"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
            409: components["responses"]["GameConflict"];
        };
    };
    cancelGame: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The cancelled game, with `status` cancelled. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Game"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
        };
    };
    getInviteMessage: {
        parameters: {
            query: {
                language: components["schemas"]["Language"];
            };
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The message. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "language": "ro",
                     *       "link": "https://courtal.app/g/7KQ2",
                     *       "text": "Fotbal 6v6, sâmbătă la 19:00. Cine vine?\nLa Făget Sport Arena, nivel mediu.\nLipsesc 1 portar, 3 fundași, 2 mijlocași și 3 atacanți.\nIntră aici: courtal.app/g/7KQ2"
                     *     }
                     */
                    "application/json": components["schemas"]["InviteMessage"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
        };
    };
    listPlayedWith: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A short list, never paged. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example [
                     *       {
                     *         "userId": "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4",
                     *         "firstName": "Vlad",
                     *         "initial": "V"
                     *       },
                     *       {
                     *         "userId": "6c1d2e3f-4a5b-4c6d-9e7f-8091a2b3c4d5",
                     *         "firstName": "Ioana",
                     *         "initial": "I"
                     *       }
                     *     ]
                     */
                    "application/json": components["schemas"]["PlayedWith"][];
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    getInvite: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /**
                 * @description The code at the end of the invite link, for example `7KQ2` in `courtal.app/g/7KQ2`. Case does not matter, because
                 *     people type links by hand.
                 */
                code: components["parameters"]["InviteCode"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The invite. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicInvite"];
                };
            };
            404: components["responses"]["InviteNotFound"];
        };
    };
    getInviteCalendar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /**
                 * @description The code at the end of the invite link, for example `7KQ2` in `courtal.app/g/7KQ2`. Case does not matter, because
                 *     people type links by hand.
                 */
                code: components["parameters"]["InviteCode"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The calendar file. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example BEGIN:VCALENDAR
                     *     VERSION:2.0
                     *     PRODID:-//Courtal//Courtal//EN
                     *     BEGIN:VEVENT
                     *     UID:3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a@courtal.app
                     *     DTSTART;TZID=Europe/Bucharest:20261212T190000
                     *     DTEND;TZID=Europe/Bucharest:20261212T203000
                     *     SUMMARY:Football 6v6
                     *     LOCATION:Făget Sport Arena
                     *     DESCRIPTION:https://courtal.app/g/7KQ2
                     *     END:VEVENT
                     *     END:VCALENDAR
                     */
                    "text/calendar": string;
                };
            };
            404: components["responses"]["InviteNotFound"];
            /** @description A "Find one later" game whose time is not set yet. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/time-not-set",
                     *       "title": "Time not set yet",
                     *       "status": 409,
                     *       "detail": "The organiser has not picked the time yet."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    joinFromInvite: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /**
                 * @description The code at the end of the invite link, for example `7KQ2` in `courtal.app/g/7KQ2`. Case does not matter, because
                 *     people type links by hand.
                 */
                code: components["parameters"]["InviteCode"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "positionId": "def"
                 *     }
                 */
                "application/json": components["schemas"]["JoinInviteRequest"];
            };
        };
        responses: {
            /** @description In, or asked. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "gameId": "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a",
                     *       "status": "accepted",
                     *       "positionId": "def"
                     *     }
                     */
                    "application/json": components["schemas"]["JoinResult"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["InviteNotFound"];
            409: components["responses"]["JoinConflict"];
            429: components["responses"]["TooManyRequests"];
        };
    };
    listOpenGames: {
        parameters: {
            query?: {
                cityId?: string;
                /** @description A sport id, or `all`. */
                sportId?: string;
                /** @description First day, in Europe/Bucharest. Default today. */
                from?: string;
                /** @description Last day, included. Default `from` plus 6 days. */
                to?: string;
                /** @description The `nextCursor` from the previous page. Leave it out for the first page. Opaque; never build one. */
                cursor?: components["parameters"]["Cursor"];
                /** @description How many items to return. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of open games. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OpenGamesPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    getGameDetail: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The game sheet. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GameDetail"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
        };
    };
    askToJoin: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "positionId": "def"
                 *     }
                 */
                "application/json": components["schemas"]["AskToJoinRequest"];
            };
        };
        responses: {
            /** @description The request is waiting for the organiser. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "gameId": "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c",
                     *       "status": "requested",
                     *       "positionId": "def"
                     *     }
                     */
                    "application/json": components["schemas"]["JoinResult"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
            409: components["responses"]["JoinConflict"];
        };
    };
    leaveGame: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Done. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
            /** @description Nothing to cancel, or the organiser tried to leave. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/organiser-cannot-leave",
                     *       "title": "Organiser cannot leave",
                     *       "status": 409,
                     *       "detail": "Cancel the game instead."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    actOnMember: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
                membershipId: string;
                /** @description `accept` or `decline` a request, or `remove` a player (the organiser cannot be removed). */
                action: components["schemas"]["MemberAction"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The game sheet after the change, with the requests list. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GameDetail"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
            409: components["responses"]["JoinConflict"];
        };
    };
    listMyGames: {
        parameters: {
            query: {
                role: "joined" | "organised";
                when?: "upcoming" | "past";
                /** @description The `nextCursor` from the previous page. Leave it out for the first page. Opaque; never build one. */
                cursor?: components["parameters"]["Cursor"];
                /** @description How many items to return. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of my games. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyGamesPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    getPlayerProfile: {
        parameters: {
            query: {
                sportId: string;
            };
            header?: never;
            path: {
                userId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The player. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "userId": "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4",
                     *       "firstName": "Cristi",
                     *       "initial": "C",
                     *       "sportId": "football",
                     *       "levelId": "adv",
                     *       "gamesPlayed": 40,
                     *       "preferredPositionId": "def"
                     *     }
                     */
                    "application/json": components["schemas"]["PlayerProfile"];
                };
            };
            401: components["responses"]["Unauthorized"];
            /** @description No such player. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
}
