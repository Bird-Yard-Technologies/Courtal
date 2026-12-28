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
         *     - the first name starts as the first word of the email before "@", and can be changed with `PATCH /api/v1/me`;
         *     - sports and level are set later, in Profile.
         *
         *     The language comes from `language`, or else from `Accept-Language` (Romanian if it is Romanian, otherwise English).
         *
         *     A link to confirm the email is sent at once, in that language (see `POST /api/v1/auth/email-confirmation/confirm`).
         *     The account works before the email is confirmed, except that no notification email goes to it and Google sign-in
         *     is not linked to it.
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
         * @description Send the ID token from Google's sign-in button. Only an email that Google marks as verified is used.
         *     - If it matches an account whose email is confirmed (`Me.emailConfirmedAt` is set), Google is linked to that
         *       account and the person is signed in.
         *     - If it matches an account whose email was never confirmed, nothing is linked and the answer is `409`
         *       `email-not-confirmed` (decision D29, Q1). The person confirms the email first, with the link from the email or
         *       by resetting the password (`POST /api/v1/auth/password-reset`, which also confirms it), then signs in with
         *       Google again. This keeps whoever signed up with someone else's address from keeping a way in.
         *     - Otherwise a new account is created with the name from Google, and `newUser` is true. Its email counts as
         *       confirmed from the start, since Google has verified it.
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
         *     `/api/v1/auth/password-reset/confirm`. With `site: management` the link opens the venue calendar's address
         *     instead, so its admins end up back in the calendar.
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
         * @description The token is the one in the emailed link, also the link in a venue admin's invitation, which is valid for 7
         *     days. It works once. Every other session of the account is signed out.
         *     Since the link proves the person reads that inbox, the email also counts as confirmed (`Me.emailConfirmedAt`).
         */
        post: operations["confirmPasswordReset"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/email-confirmation": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Send the link to confirm my email again
         * @description For "Send the link again". Emails a new single-use link to the signed-in user's address, in the account's
         *     language. The link is valid for 1 hour and opens the website at `/confirm-email?token=...`; that page sends the
         *     token to `POST /api/v1/auth/email-confirmation/confirm`. Links sent earlier keep working until they expire.
         *
         *     Always `202`: when the email is already confirmed, nothing is sent. Too many links in a short time get `429`.
         */
        post: operations["sendEmailConfirmation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/email-confirmation/confirm": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Confirm my email with the link from the email
         * @description The token is the one in the emailed link. It works once and for 1 hour. It needs no session, because the link
         *     may be opened in another browser than the one used to sign up. Afterwards `Me.emailConfirmedAt` is set, and
         *     notification emails start (`GET /api/v1/me/notification-settings`).
         *
         *     A link from changing the email (`POST /api/v1/me/email`) is confirmed here too: `Me.email` becomes the address
         *     the link was sent to.
         *
         *     A link sent to an address the account no longer has is treated as expired. So is a link to change the email
         *     once another one was asked for.
         */
        post: operations["confirmEmail"];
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
         *     The coming games the person organises are cancelled and their players are told, and their series end.
         *     They leave the coming games of others, and those organisers are told. Their groups are deleted and the
         *     members are told.
         *     Courts booked in the app that have not started are cancelled, and the venue keeps neither the name nor the
         *     number of any booking made in the app.
         */
        delete: operations["deleteMe"];
        options?: never;
        head?: never;
        /**
         * Change name, city, main sport or language
         * @description Send only the fields to change. The website keeps `language` in step with the browser language (decision D4)
         *     only while `Me.languageSetByHand` is `false`. When the person picks a language, send `language` together with
         *     `languageSetByHand: true`: from then on no client changes `language` from the browser or the phone, on any
         *     device. Sending `languageSetByHand: false` goes back to following the browser.
         *     To clear `lastName`, send an empty string; `null` is not accepted, because it cannot be told apart from a
         *     field that was left out. The photo has its own endpoints (`PUT` and `DELETE /api/v1/me/photo`).
         */
        patch: operations["updateMe"];
        trace?: never;
    };
    "/api/v1/me/email": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Change my email
         * @description Emails a single-use link to the new address, in the account's language, and tells the old address about it.
         *     Nothing changes until the link is opened: the account keeps its old email, for signing in and for
         *     notifications. The link is valid for 1 hour and opens the website at `/confirm-email?token=...`, like the link
         *     sent after sign-up; that page sends the token to `POST /api/v1/auth/email-confirmation/confirm`. Then
         *     `Me.email` is the new address, it counts as confirmed, and signing in with email and password uses it. Signing
         *     in with Google keeps working as before.
         *
         *     Asking again, for the same or another address, stops the earlier link from working. Too many links in a short
         *     time get `429`.
         */
        post: operations["changeMyEmail"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Change my password, or set one
         * @description - An account with a password (`email` in `Me.signInMethods`) sends `currentPassword` too. When it is missing or
         *       wrong, the answer is a `400` with `currentPassword` in `errors`.
         *     - An account that only signs in with Google has no password yet: it sends `newPassword` alone, and can then
         *       also sign in with `Me.email` and the password.
         *
         *     Every session of the account ends, on every device, and the answer is a new session for this one, delivered
         *     like a sign-in (`Courtal-Session`). Too many tries in a short time get `429`.
         */
        put: operations["setMyPassword"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/photo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Add or change my photo
         * @description A form with one image: JPEG or PNG, at most 5 MB, checked by its content and not only its name. The server
         *     turns it the right way up, makes it smaller (at most 512 pixels on its longer side) and stores it as a new
         *     JPEG without anything else the file carried, such as the place where the picture was taken. The photo sent is
         *     not kept. It replaces the photo I had, whose address stops working.
         *
         *     Who sees it is described on `AvatarUrl`. At most 10 photos per person per hour.
         */
        put: operations["setMyPhoto"];
        post?: never;
        /**
         * Remove my photo
         * @description Deletes the photo. Everyone sees my initial again. Also `204` when I had none. Deleting the account deletes
         *     the photo too.
         */
        delete: operations["deleteMyPhoto"];
        options?: never;
        head?: never;
        patch?: never;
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
         *     A position changed here counts as chosen by hand: a level survey answer never replaces it
         *     (`submitLevelSurvey`). Sending a sport's position unchanged keeps where it came from.
         */
        put: operations["setMySports"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/level-surveys/{sportId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A sport id from the reference data, for example `padel`. */
                sportId: components["parameters"]["SportId"];
            };
            cookie?: never;
        };
        /**
         * A sport's level survey
         * @description The questions and answers to show, one question per screen, in this order and in the signed-in user's
         *     language. How answers are scored is not part of it (docs/level-survey.md).
         *
         *     A question with `showIf` is a follow-up: show it only after the player chose one of `showIf.answerIds` for
         *     `showIf.questionId`, and hide it again, dropping its answer, if they go back and change that answer. A question
         *     whose `showIf.questionId` is hidden is hidden too, at any depth, and so is its answer. A question with
         *     `scored: false` is a context question: it is stored but never changes the level, and the screen says so.
         *     A sport has at most 10 questions on any one path (D29 Q9).
         */
        get: operations["getLevelSurvey"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/levels": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My levels
         * @description One entry per sport whose survey I took, in the order of the reference data's sports.
         */
        get: operations["listMyLevels"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/levels/{sportId}/survey": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A sport id from the reference data, for example `padel`. */
                sportId: components["parameters"]["SportId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Send my survey answers and get my level
         * @description Every question that is shown answered once, and no hidden one: a follow-up is shown only when its
         *     `showIf` answer was chosen and its `showIf` question is itself shown (`getLevelSurvey`). Otherwise the answers
         *     are refused with 400.
         *
         *     `version` is the `LevelSurvey.version` the answers are for. When the sport's survey has changed since it was
         *     loaded, the answers are refused with 409 `survey-changed`, so the screen can say the questions changed and
         *     load the new survey.
         *
         *     The level is scored as docs/level-survey.md says: only the shown scored questions count, context questions
         *     (`scored: false`) are stored and never scored, an answer's limit lowers the values of older history, then
         *     the weighted average, at least the highest floor from past competition, at most the lowest cap, rounded to
         *     0.1. It replaces any earlier result for this sport, resets
         *     the adjustment to 0 and records the survey's current version (`surveyVersion`). The sport is added to my
         *     sports if it was not there.
         *
         *     An answer with a `positionId` sets my preferred position for the sport (`MySport.preferredPositionId`),
         *     unless I chose one by hand; a position an earlier survey set is replaced.
         */
        post: operations["submitLevelSurvey"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/levels/{sportId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A sport id from the reference data, for example `padel`. */
                sportId: components["parameters"]["SportId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Move my level by up to 0.5
         * @description The result screen's slider: `adjustment` from -0.5 to 0.5 in steps of 0.1, added to the survey's level
         *     (kept within 0 to 7). Sending 0 goes back to the survey's level.
         */
        patch: operations["adjustMyLevel"];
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
         *     - `linkJoin` says how people with the invite link join: straight away or after the organiser's approval (D2);
         *     - `groupId` makes it a game of one of my groups ("For a group"), whose members sign up for it;
         *     - `courtBooking` books the court in the same step. If the time was just taken, no game is made.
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
         *
         *     For a game of a series, `scope` says what the edit changes (E10):
         *     - `this` (default): only this game. `repeat` must stay as the series has it.
         *     - `following`: this game and the ones the series creates after it. The next games copy this game's settings,
         *       weekday and time. `repeat: once` ends the series; switching between `weekly` and `biweekly` changes it.
         *
         *     For a game that is not in a series, `scope` is ignored, and turning `repeat` on starts a series from it.
         *
         *     When a game with a court booked goes to another time or place, `courtBooking` has to say what happens to the
         *     court; without it the answer is `court-booked` and nothing is changed.
         *
         *     With `basedOn`, an edit of a game that was changed since it was read is refused with `game-changed`, so that it
         *     does not undo the other change.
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
    "/api/v1/games/{gameId}/calendar.ics": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        /**
         * One of my games as a calendar file
         * @description The same `.ics` file as `getInviteCalendar`, for "Add to calendar" on the game sheet and the organiser sheet:
         *     the same event, so adding it from both places keeps one event in the calendar. For the organiser and the
         *     players with a spot; to anyone else, someone who asked to join or is on the reserve list included, the game
         *     does not exist. Not available for "Find one later" games until the time is set. The title is in the
         *     account's language.
         */
        get: operations["getGameCalendar"];
        put?: never;
        post?: never;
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
         *     already in, and a player the organiser blocked gets `404` `invite-not-found` (`blockPlayer`).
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
         *     - In a group's game whose list is not decided yet, it is always a request.
         *
         *     For "Find one later" games, send the days and time windows the person can play instead of a position.
         *
         *     A player the organiser blocked gets `404` `invite-not-found`, as if the game did not exist (`blockPlayer`).
         */
        post: operations["joinFromInvite"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/invites/{code}/waiting-list": {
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
         * Wait for a free spot
         * @description From the invite link of a full game, or for a position that is full.
         *     The same waiting list as in groups (D29, Q18): when a spot opens, everyone waiting for it is offered it
         *     (`spot_offer`, `mySpotOffers`) and the first to take it (`takeSpotOffer`) gets it. When the organiser accepts
         *     each player, taking it sends a request. Asking again for another position moves me to the end of its line.
         *     `leaveGame` stops the waiting.
         *
         *     409 `spot-free` when there is a free spot to take instead, `not-for-groups` in a group's game, where members
         *     sign up, `time-not-set` for "Find one later", and `request-declined` when the organiser declined or removed me.
         */
        post: operations["waitFromInvite"];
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
         *     organises are left out; they show as "Organised by you" from `/api/v1/me/games`. Games organised by someone I
         *     blocked, or who blocked me, are left out too (`blockPlayer`). Sorted by start time.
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
         *     `membershipId` for removing them. Visible to the game's players and requesters, to its organiser, to the
         *     members of its group, to anyone with an open spot offer for it (`listMySpotOffers`), and to anyone signed in
         *     when the game is open to everyone, except a player the organiser blocked who is not in it yet (`blockPlayer`).
         *     A player who left after the late time still sees it, with `myLeftLate: true`.
         *     To others it does not exist.
         *     In a game of a group, `signUp`, `myReservePlace`, `mySpotOffers` and `myAttendance` carry only my own place.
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
    "/api/v1/games/{gameId}/waiting-list": {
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
         * Wait for a free spot
         * @description From an open game, for one of its public positions, when it is full.
         *     The same waiting list as in groups (D29, Q18): when a spot opens, everyone waiting for it is offered it
         *     (`spot_offer`, `mySpotOffers`) and the first to take it (`takeSpotOffer`) gets it. When the organiser accepts
         *     each player, taking it sends a request. Asking again for another position moves me to the end of its line.
         *     `leaveGame` stops the waiting.
         *
         *     409 `spot-free` when there is a free spot to take instead, `not-for-groups` in a group's game, where members
         *     sign up, `time-not-set` for "Find one later", and `request-declined` when the organiser declined or removed me.
         */
        post: operations["waitForSpot"];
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
         *     Besides the `JoinConflict` types, a 409 can be `request-declined` (the organiser already declined or removed
         *     this person; cancelling your own request or leaving does not count) or `time-not-set` ("Find one later" games
         *     take players through the invite link, which asks when they can play).
         *
         *     A player the organiser blocked gets `404`, as if the game did not exist (`blockPlayer`).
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
         *     leave their own game; they cancel it instead. Cancelled and past games keep their roster.
         *
         *     In a game outside a group with `lateCancelHours`, a player with a spot who leaves less than that many hours
         *     before the start gets `attendance: late_cancel`. The organiser sees them on the game sheet with
         *     `leftLate: true`; the player sees only their own (`GameDetail.myLeftLate`).
         *
         *     In a game of a group, this works as "Not this week" (`declineThisWeek`), from `signed_up`, `reserve` or
         *     `accepted`: my status becomes `declined_week`, I am in the organiser's `left` list, and I am not asked to sign
         *     up again. A player with a spot who leaves after the group's `lateAfter` time gets `attendance: late_cancel`
         *     (`lateCancel` on the list), which only the organiser and the player see. A spot that opens after the list is
         *     decided goes to a replacement in waves (`startReplacement`).
         */
        delete: operations["leaveGame"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/my-spot/confirm": {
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
         * Confirm I play in this game of a series
         * @description D8: the next game of a series keeps last time's players in their spots, each with `myStatus: to_confirm`, and
         *     each confirms for this week. Confirming makes it `accepted`. To say no, leave the game (`DELETE my-spot`),
         *     which frees the spot. Confirming twice changes nothing.
         *
         *     Not for a series linked to a group (D29 Q25): there the roster does not carry over and nobody is `to_confirm`.
         *     Each new game of the group has sign-up instead (`signUpForGame`), and sign-up never opens before the game
         *     exists. On a group game, confirming changes nothing.
         */
        post: operations["confirmMySpot"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/series/{seriesId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                seriesId: string;
            };
            cookie?: never;
        };
        /**
         * A repeating game's series
         * @description Organiser only; to anyone else it does not exist.
         */
        get: operations["getSeries"];
        /**
         * Pause, resume or end a series, or set its last day
         * @description Organiser only. Send both fields, as `GET` gave them, with the change.
         *     - `status: paused` stops creating games until `status: active` again. On resume, the next game is the first
         *       one on the series' weekday that is still at least a day away.
         *     - `status: ended` stops it for good. A game already created stays; cancel it on its own if needed.
         *     - `endsOn` is the last day a game may be on; `null` repeats with no end.
         *
         *     Games already created are not changed.
         */
        put: operations["updateSeries"];
        post?: never;
        delete?: never;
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
         * @description Organiser only; to anyone else the game does not exist. Accepting fails cleanly if the position filled up in
         *     the meantime. A 404 with type `member-not-found` means the membership is not in this game. Besides the
         *     `JoinConflict` types, a 409 can be `not-a-request` (accept or decline on something that is not a waiting
         *     request), `not-a-player` (remove on someone not in the game) or `organiser-cannot-leave` (remove on the
         *     organiser).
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
         *     A game is upcoming until it ends. Cancelled games are left out, except among the upcoming games I organised while
         *     somebody who had paid has not got the money back (`status: cancelled`). "Find one later" games sort by their
         *     first candidate day and stay upcoming until the last one has passed.
         *
         *     With `role=joined`, the games of my groups are listed too once their sign-up opens, with `myStatus: null`
         *     and `signUpClosesAt` while I have not answered ("Sign up by Saturday 20:00"). After "Not this week" or after
         *     leaving, the game stays listed with `myStatus: declined_week` and `signUpClosesAt: null`, so I am not asked
         *     again.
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
         * @description The sheet that opens when you tap a player: photo or initial, first name, level in the sport, games played and
         *     preferred position, and whether I blocked them. Never contact details or the last name.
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
    "/api/v1/players/{userId}/photo": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                userId: string;
            };
            cookie?: never;
        };
        /**
         * A player's photo
         * @description The image behind an `avatarUrl`. Use the address exactly as it was sent, with its `v`: it changes with every
         *     new photo, so the image can be kept in the browser's private cache. Only for me and the people `AvatarUrl`
         *     lists; to anyone else the photo does not exist.
         */
        get: operations["getPlayerPhoto"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/notifications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My notifications
         * @description Newest activity first. Bursts are grouped while unread: a second request to join the same game, or a second
         *     chat message, updates the unread notification (its `count`, `text` and `updatedAt`) instead of adding one.
         *     The text is written in the user's language when the notification is created or updated (D4). Nobody is
         *     notified about their own action. `unreadCount` counts every unread notification, not only this page's.
         */
        get: operations["listNotifications"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/notifications/read": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Mark notifications read
         * @description The ones listed in `ids`, or all of them when `ids` is left out or empty. Ids that are not mine are ignored.
         */
        post: operations["markNotificationsRead"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/notification-settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Which notifications reach me by email and push
         * @description One row per notification type, always all of them. The in-app list always gets every notification; these
         *     settings only decide the extra channels.
         *
         *     Email goes only to a confirmed address. While `Me.emailConfirmedAt` is `null`, no notification email is sent,
         *     whatever `email` says here; the settings are kept and apply once the email is confirmed. Push and the in-app
         *     list are not affected. Emails about the account itself (password reset, confirming the email) always go.
         *
         *     Defaults until changed:
         *     - `join_request`, `request_accepted`, `request_declined`: email and push;
         *     - `chat_message`: push only;
         *     - every other type: email and push.
         *
         *     Grouping also holds here: a burst grouped into one notification sends one email, when it starts, and updates the
         *     same push instead of adding more.
         *
         *     `pushPublicKey` is the server's VAPID key for `pushManager.subscribe({ applicationServerKey })`, or `null`
         *     when push is not set up on this server.
         */
        get: operations["getNotificationSettings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Turn email or push on or off for some types
         * @description Only the types listed change. Answers with all the settings.
         */
        patch: operations["updateNotificationSettings"];
        trace?: never;
    };
    "/api/v1/me/push-subscriptions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Receive push in this browser
         * @description Send the browser's `PushSubscription` after `pushManager.subscribe`, as `subscription.toJSON()` gives it.
         *     - Sending the same endpoint again updates it; if it belonged to someone else (a shared browser), it moves to me.
         *     - The endpoint must be an HTTPS address of a known push service (Google, Mozilla, Apple, Microsoft).
         *     - The server removes a subscription by itself when the push service says it expired.
         *
         *     Each push carries a `PushMessage` as JSON, for the service worker to show.
         */
        post: operations["addPushSubscription"];
        /**
         * Stop push in this browser
         * @description For turning push off in this browser, or on sign-out. An endpoint that is not mine is ignored.
         */
        delete: operations["removePushSubscription"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/chats": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My chats, the Chats inbox
         * @description The chats of the games I organise or play in (accepted). Latest activity first: the last message, or when the
         *     chat was created. `unreadCount` counts every chat with unread messages, for the badge on the chat icon.
         */
        get: operations["listChats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/chats/{chatId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                chatId: components["parameters"]["ChatId"];
            };
            cookie?: never;
        };
        /**
         * A chat's header
         * @description The title, "{n} players", and whether the chat is still open. Members only; to others it does not exist.
         */
        get: operations["getChat"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/chat": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        /**
         * A game's chat
         * @description For the ways in from a game: the share screen, the organiser sheet and the game sheet once you are in. The
         *     organiser and accepted players only; to others it does not exist.
         */
        get: operations["getGameChat"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/chats/{chatId}/messages": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                chatId: components["parameters"]["ChatId"];
            };
            cookie?: never;
        };
        /**
         * A chat's messages
         * @description Newest first, with paging; the chat screen shows them oldest at the top. Members only.
         */
        get: operations["listChatMessages"];
        put?: never;
        /**
         * Send a message
         * @description Messages are sent here, not over the live connection. The message is also pushed to every member subscribed
         *     to the chat's topic, the sender included, as a `message` event; clients drop the copy whose `id` they already
         *     have. A read-only chat answers 409 `chat-closed`.
         */
        post: operations["sendChatMessage"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/chats/{chatId}/read": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                chatId: components["parameters"]["ChatId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Mark a chat read
         * @description Everything in the chat up to now. Opening a chat marks it read. Also works on a read-only chat.
         */
        post: operations["markChatRead"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/match-requests": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My open requests
         * @description For "Your requests" on Home. Only open requests, newest first; cancelled ones are left out. A person can have
         *     more than one.
         */
        get: operations["listMatchRequests"];
        put?: never;
        /**
         * Send a request
         * @description "Send request" on the Find a match sheet. The request stays open until the person cancels it; matches are
         *     listed with `GET /api/v1/me/match-requests/{requestId}/matches`.
         *     Sending the same search again while its request is open does not make another one: the open one comes back
         *     with 200.
         */
        post: operations["createMatchRequest"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/match-requests/{requestId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                requestId: components["parameters"]["MatchRequestId"];
            };
            cookie?: never;
        };
        /**
         * One of my requests
         * @description Open or cancelled. Someone else's request does not exist.
         */
        get: operations["getMatchRequest"];
        /**
         * Edit a request
         * @description Replaces everything the person picked, for example after changing the filters on the results screen. Only
         *     open requests can be edited.
         */
        put: operations["updateMatchRequest"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/match-requests/{requestId}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                requestId: components["parameters"]["MatchRequestId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cancel a request
         * @description "Cancel request" on the results screen. Cancelling twice changes nothing.
         */
        post: operations["cancelMatchRequest"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/match-requests/{requestId}/matches": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                requestId: components["parameters"]["MatchRequestId"];
            };
            cookie?: never;
        };
        /**
         * The matches for one request
         * @description The results screen: open games that fit the request now. A game fits when all of these hold (decision D7):
         *     - the same sport and city;
         *     - my level for the sport is inside the game's level range (`LevelId`). With no level I match Beginner
         *       games only;
         *     - it starts on one of the request's days, inside its time windows or hours;
         *     - its venue is within `distanceKm` of `near`. Without `near`, or for a game at a place with no map
         *       location, the distance is not used;
         *     - it has a free spot open to everyone.
         *
         *     Games the person organises, and games they already asked for or joined, are left out, and so are games
         *     organised by someone they blocked or who blocked them (`blockPlayer`). A cancelled request has no matches.
         *
         *     The order does not change which games match. Games come closest level first: by the gap between my level
         *     in the sport and the middle of the game's `playersLevel` span, then soonest first. Games with no span
         *     (`playersLevel: null`) come after the others, soonest first. With no level of mine, every game is ordered
         *     soonest first.
         *
         *     On the Prism mock, the default answer has two matches; send `Prefer: example=none` for the empty result.
         */
        get: operations["listMatches"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/map-loads": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Count one map load, before showing the venue map
         * @description The website calls this right before it loads Google's map in Organise (COURTAL-130, decision D25), and loads
         *     the map only on 200. Each call counts one load for the signed-in person.
         *     - Up to `limit` loads per person per day (70 by default); a day is a calendar day in Europe/Bucharest.
         *     - Over the limit it answers 429 `map-limit-reached`, with `Retry-After` in seconds until the next day starts.
         *       Show the venue search without the map until then.
         *
         *     Only the person, the day and the count are kept: not where they are or which venue they looked at.
         */
        post: operations["countMapLoad"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/places": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Search the towns and communes by name
         * @description The place search, for a player who does not share their location (decision D5). Case and accents do not
         *     matter, so "brasov" finds "Brașov". The best matches come first: names that start with `q`, then towns before
         *     communes, then the larger places. Each result has its county, so places with the same name can be told apart.
         *
         *     A short list: at most `limit` results and no paging.
         */
        get: operations["searchPlaces"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/places/locate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Find the town or commune a location is in
         * @description Answers which place the location falls in, and its city. Nothing is kept: to save the player's place, use
         *     `PUT /api/v1/me/place`. The location goes in the body, not the address, so it never appears in a log.
         */
        post: operations["locatePlace"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/places/{placeId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                placeId: string;
            };
            cookie?: never;
        };
        /** One town or commune, with its city */
        get: operations["getPlace"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/place": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Set my place, from my location or from the place search
         * @description Decision D5: Courtal takes the player's place from the device's location, and a player who does not share it
         *     picks the place from `GET /api/v1/places`. Send exactly one of `location` and `placeId`.
         *     - **`location`:** the place is the one the location falls in, and the location is kept with the profile, so
         *       the Courts tab can sort by distance. It is the player's own data: it appears only in `Me`, never in anything
         *       another player can see, and it is deleted with the account.
         *     - **`placeId`:** the place is set and any saved location is deleted.
         *
         *     The player's `cityId` becomes the place's city. Answers with the updated user.
         */
        put: operations["setMyPlace"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/venue-pins": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The venues in a map area, for the pins on the venue map
         * @description The venue map in Organise (COURTAL-130, decision D25) asks for the pins of the area on screen each time the map
         *     stops moving. Only venues with a map location are returned.
         *     - At most 300 pins. When the area holds more, `truncated` is `true` and the map asks the person to zoom in.
         *     - The area may not be larger than 2 degrees each way; a larger one is a 400 on the field that is too wide.
         *     - `locationSource` says whose location each pin uses, for the credit (D25).
         */
        get: operations["listVenuePins"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/venues": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Venues in a city, or across Romania
         * @description The Courts tab and the venue search in Organise. `q` searches the name and short name; case and accents do not
         *     matter, so "faget" finds "Făget".
         *     - **Where:** a city and its communes (`cityId`), the player's own city when `cityId` is left out, or the whole
         *       country with `cityId=all`, which the venue search in Organise uses.
         *     - **Order:** by name, or with `sort=distance` by distance from the location saved with the player's place
         *       (`PUT /api/v1/me/place`). Without a saved location, `distance` falls back to name order and `distanceKm` is
         *       `null`. No location is ever sent in the query.
         *     - **Paging:** cursor paging, as in `CONVENTIONS.md`. Follow `nextCursor` until it is `null`.
         *     - **Sports:** a venue whose sports the team has not filled in yet has an empty `sportIds` (D5). It is listed
         *       with `sportId=all` and left out of every other sport filter.
         */
        get: operations["listVenues"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/venues/{venueId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                venueId: string;
            };
            cookie?: never;
        };
        /** One venue, for the venue sheet */
        get: operations["getVenue"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/venues/{venueId}/court-times": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                venueId: string;
            };
            cookie?: never;
        };
        /**
         * A venue's free and taken times on a day
         * @description Every start inside the opening hours for this sport and length, soonest first. Times too close to now are left
         *     out, and a day the venue is closed has none. A taken time never says who has it or why.
         */
        get: operations["getCourtTimes"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/court-bookings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My court bookings
         * @description Made in the app, or from the WhatsApp number linked to my account.
         *     - `upcoming`: confirmed ones that have not ended, soonest first.
         *     - `past`: ended or cancelled ones, newest first.
         */
        get: operations["getMyCourtBookings"];
        put?: never;
        /**
         * Book a court
         * @description Confirmed at once. The first free court in the venue's order is booked. Paid at the venue, never here.
         *
         *     Send a new `idempotencyKey` for each booking the player makes, and the same one when repeating a request that
         *     got no answer: it then returns the booking already made.
         */
        post: operations["bookCourt"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/court-bookings/{bookingId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["MyCourtBookingId"];
            };
            cookie?: never;
        };
        /** One of my court bookings */
        get: operations["getMyCourtBooking"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/court-bookings/{bookingId}/calendar.ics": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["MyCourtBookingId"];
            };
            cookie?: never;
        };
        /**
         * One of my court bookings as a calendar file
         * @description For "Add to calendar" on my booking: the venue, the court, the time and a link to the booking. Adding it again
         *     after the booking moved changes the same event.
         */
        get: operations["getMyCourtBookingCalendar"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/court-bookings/{bookingId}/move": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["MyCourtBookingId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Move my booking to another time
         * @description At the same venue, for the same sport, following the same rules as a new booking, and until `changeUntil`. The
         *     old time is given up only when the new one is booked. The price is the new time's.
         */
        post: operations["moveMyCourtBooking"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/court-bookings/{bookingId}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["MyCourtBookingId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cancel my booking
         * @description Until `changeUntil`; after that only the venue can. One already cancelled is fine.
         */
        post: operations["cancelMyCourtBooking"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/same-time": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * What I already have at a time
         * @description The games I am in or organise and the courts I booked that overlap the time, soonest first, at most 5. To tell
         *     me before I book, join or organise something else then. Nothing is refused because of it. A game with its court
         *     is one entry.
         */
        get: operations["getMyPlansAt"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/court-alerts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The taken times I wait for
         * @description Soonest first, at most 10. One I was told about, or whose time has come, is no longer here.
         */
        get: operations["getMyCourtAlerts"];
        put?: never;
        /**
         * Tell me when a taken time is free
         * @description For a time that `getCourtTimes` shows as taken. When it can be booked again, I get one `court_free`
         *     notification. The time is not held for me. Nobody sees who waits, not the venue either. Asking twice gives the
         *     same alert, and it ends when I book that time.
         */
        post: operations["askForCourt"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/court-alerts/{alertId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                alertId: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Stop waiting for a time
         * @description One that is gone already is fine.
         */
        delete: operations["deleteMyCourtAlert"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/whatsapp": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Whether my WhatsApp is linked
         * @description The number itself is never in an answer.
         */
        get: operations["getMyWhatsApp"];
        put?: never;
        post?: never;
        /**
         * Unlink my WhatsApp
         * @description Bookings made from that number no longer show in my account; the venue still has them. Fine when nothing is
         *     linked.
         */
        delete: operations["unlinkMyWhatsApp"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/whatsapp/reminders": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Turn reminders on WhatsApp on or off
         * @description A booked court is reminded 24 hours and 3 hours before (decision D35), on WhatsApp while a number is linked. Off,
         *     the reminders come in Courtal instead, as the settings for `court_booking_reminder` say. The player can also
         *     write it to the bot.
         */
        put: operations["setWhatsAppReminders"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/whatsapp/link": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Get a WhatsApp link with a one-time code
         * @description Opens a chat with Courtal's bot with the code typed in. When the player sends it from their own WhatsApp, the
         *     bot names this account and asks whether to link the number to it; a number linked to another account moves to
         *     this one. The code works once, for 15 minutes, and a new one replaces it.
         */
        post: operations["startWhatsAppLink"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/voice": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Whether I can talk to the assistant, and for how long */
        get: operations["getVoiceAssistant"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/voice-conversations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Start talking to the assistant
         * @description Give this the WebRTC offer of the browser, with its microphone, and use the answer: the sound then goes straight
         *     between the browser and OpenAI. This server started the conversation with its own key, runs everything the
         *     assistant does and can end it at any time.
         *     - One conversation at a time: starting another ends the one before.
         *     - Before it books, moves or cancels anything, the assistant says what and waits for a yes.
         *     - It ends by itself when `secondsLeft` is over, or when the month's amount is spent.
         *     - Neither the sound nor the words are stored here.
         *
         *     The browser follows it through the provider's events on its data channel. This server adds to the `metadata` of
         *     an answer:
         *     - `question` and `asks` (`book`, `move`, `cancel` or `other`): this sentence is being asked, exactly as here.
         *       Show it with a yes and a no, for `answerVoiceConversation`.
         *     - `did`: something was booked, moved, cancelled or made, so load bookings and games again.
         *     - `link` and `venue`: the assistant speaks of a venue it cannot book; this is that venue's own booking page.
         */
        post: operations["startVoiceConversation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/voice-conversations/{conversationId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                conversationId: string;
            };
            cookie?: never;
        };
        /**
         * Whether a conversation still goes on, and why it ended
         * @description Ask when the connection closes. A conversation is kept for a day, without anything that was said.
         */
        get: operations["getVoiceConversation"];
        put?: never;
        post?: never;
        /**
         * Stop talking to the assistant
         * @description Fine when it has already ended.
         */
        delete: operations["endVoiceConversation"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/voice-conversations/{conversationId}/messages": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Type to the assistant instead of talking
         * @description For a player without a microphone, or in a noisy place. It stops what the assistant is saying.
         */
        post: operations["typeToVoiceConversation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/voice-conversations/{conversationId}/answer": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Say yes or no with a button
         * @description Answers the question that waits, as the spoken yes or no does. A yes does what was asked at once, and the
         *     assistant says the result.
         */
        post: operations["answerVoiceConversation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/stats": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My numbers on the Profile tab
         * @description Counted from finished games only: a game is finished once its end time has passed, unless it was cancelled.
         *     - `gamesPlayed`: games I was in, as a player or the organiser.
         *     - `organised`: those of them I organised.
         *     - `newPlayers`: people with an account I met in those games, each counted once.
         *     - `sports`: per sport, my level and games played. Every sport I set a level for or played, in the seed's order.
         */
        get: operations["getMyStats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/badges": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My badges
         * @description Every badge from the seed in its order, earned or in progress ("4 of 5"). Progress is updated when games
         *     finish, not when this is read.
         *     - `first_game`, `first_organised`: a finished game played, or organised.
         *     - `full_squad`: a finished game I organised had every spot taken.
         *     - `three_sports`: finished games in three different sports.
         *     - `new_people_5`: five finished games where I met at least one person for the first time.
         *     - `weeks_in_row_4`: at least one finished game in each of four consecutive weeks, Monday to Sunday in
         *       Europe/Bucharest. Progress is the longest run so far.
         */
        get: operations["listMyBadges"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/history": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My past games
         * @description The History list on the Profile tab: finished games I was in, newest first. `newToYou` counts the people with
         *     an account I played with for the first time in that game; meeting them again later does not count again.
         */
        get: operations["listMyHistory"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/bug-reports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The team's list of reports
         * @description Newest first. Only for the team (the `TEAM_EMAILS` setting); anyone else gets 403.
         */
        get: operations["listBugReports"];
        put?: never;
        /**
         * Send a bug report
         * @description The bug report sheet. A form with an optional screenshot: PNG, JPEG or WebP, at most 5 MB, checked by its
         *     content and not only its name. Reports marked "Blocks me" are also emailed to the team. At most 10 reports per
         *     person per hour.
         */
        post: operations["sendBugReport"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/bug-reports/{reportId}/screenshot": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                reportId: string;
            };
            cookie?: never;
        };
        /**
         * A report's screenshot
         * @description Only for the team. A report without a screenshot, or an unknown report, is 404.
         */
        get: operations["getBugReportScreenshot"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/reports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Report a player, a chat message or a game's notes
         * @description "Report" on a player's sheet, on a chat message and on a game's notes. Send `userId` to report a player,
         *     `messageId` to report a chat message, or `gameId` to report the notes of a game; exactly one of the three. A
         *     message can be reported only by a member of its chat, and the player reported is its sender. Notes can be
         *     reported by anyone who sees the game's sheet, and the player reported is the organiser. Nobody can report
         *     themselves.
         *
         *     The report is stored and emailed to the team, with the text of the message or the notes, and with the photo
         *     the player has at that moment, so a photo is reported by reporting its player. The reported
         *     player is not told, and no response anywhere shows who reported whom. At most 10 reports per person per hour.
         */
        post: operations["sendReport"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/blocks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The players I blocked
         * @description For the blocked list in Profile settings. Newest first, by first name and initial only.
         */
        get: operations["listMyBlocks"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/blocks/{userId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                userId: string;
            };
            cookie?: never;
        };
        get?: never;
        /**
         * Block a player
         * @description "Block" on a player's sheet. Blocking twice is fine. The player is not told. Blocking works both ways for
         *     what each of us sees (decision D29, Q2):
         *     - they cannot ask to join, or join from the invite link, any game I organise. Those games do not exist for
         *       them: the game sheet, the invite page (when they are signed in) and joining answer `404`;
         *     - they cannot join or be invited to a group I organise: the group's link page (when they are signed in) and
         *       joining answer `404` `group-invite-not-found`;
         *     - we never see each other's open games and are never matched: in the open games list (Home and the Games
         *       tab) and in Find a match, games organised by either of us are left out for the other.
         *
         *     My own requests that still wait, to join their games or groups, are taken back.
         *
         *     A block does not change what already happened: a game we are both in, a request they already sent and our chat
         *     messages stay as they are. The organiser can still decline or remove the player as usual.
         */
        put: operations["blockPlayer"];
        post?: never;
        /**
         * Unblock a player
         * @description Everything blocking hid shows again. Unblocking someone who is not blocked is fine.
         */
        delete: operations["unblockPlayer"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/players/{userId}/suspend": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                userId: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Suspend an account
         * @description Only for the team (the `TEAM_EMAILS` setting); anyone else gets 403. Suspending twice is fine.
         *
         *     What happens (decision D29, Q2):
         *     - every session of the account ends, and it can no longer sign in: sign-in with email or Google, and
         *       refreshing a session, answer `403` `account-suspended`;
         *     - every game it organises that has not started yet is cancelled, and its players and requesters get the usual
         *       `game_cancelled` notification;
         *     - its spots and requests in other people's games stay as they are; the organisers can remove them.
         */
        post: operations["suspendPlayer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/players/{userId}/reinstate": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                userId: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Lift a suspension
         * @description Only for the team. The person can sign in again. Games cancelled by the suspension stay cancelled. Lifting a
         *     suspension that is not there is fine.
         */
        post: operations["reinstatePlayer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/cost-split": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        /**
         * The organiser's cost split
         * @description "Split the cost" on the organiser sheet. The organiser only; to anyone else the game does not exist. Before a
         *     price is set, `priceRon`, `method` and `shareRon` are `null`.
         *
         *     From the game's start it is also the attendance list (F5): each player's `attendance` sits next to Paid / Not
         *     paid, in one list. Attendance and late cancellations are visible to the organiser only; a player sees their
         *     own in the game sheet (`GameDetail.myAttendance`). It is set with `setAttendance`.
         *
         *     Once the game is cancelled it lists only who had paid, with all of it to give back (`differenceRon`), until
         *     the organiser marks them Not paid.
         */
        get: operations["getCostSplit"];
        /**
         * Set the court price and the payment method
         * @description Each share is the price divided by the people in the split, rounded up to the whole RON: 200 RON for 7 players
         *     is 29 RON each. In the split are the organiser, everyone with a spot (friends added by name included) and the
         *     late leavers the organiser chose to include (`setLateLeaverInSplit`). Requests already sent to players who have
         *     not paid get the new share and method at once, without another notification (COURTAL-381). A cancelled game
         *     answers 409 `game-cancelled`.
         */
        put: operations["setCostSplit"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/cost-split/players/{membershipId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
                membershipId: string;
            };
            cookie?: never;
        };
        get?: never;
        /**
         * Mark a player Paid or Not paid
         * @description The Paid / Not paid toggle, set by hand by the organiser. Works for friends added by name too. A membership that
         *     is not a player in this game answers 404 `member-not-found`.
         *
         *     Marked Paid, the player paid the share as it is now (`paidRon`). When it changes later, `differenceRon` says by
         *     how much; marking them Paid again says that is settled too.
         */
        put: operations["setPlayerPaid"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/cost-split/late-leavers/{membershipId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
                membershipId: string;
            };
            cookie?: never;
        };
        get?: never;
        /**
         * Include a late leaver in the split, or leave them out
         * @description When someone leaves late, the others pay more. The organiser may keep that person in the split: it is the
         *     organiser's choice in each game, and off by default (decision D29, Q6). Only for a player with
         *     `lateLeaver: true`, who left after the late time of the game (`lateCancelHours`) or of its group (`lateAfter`).
         *
         *     Included, they count in the split, so everyone's share goes down, and they get the payment request and the
         *     reminders like a player. When requests are already out, theirs goes out with the next reminder, and the others
         *     see the new share at once. Left out again, they get no new request or reminder.
         *
         *     It is a request only, never a charge: Courtal takes no money, and the organiser marks who paid by hand (D9).
         *
         *     Someone who is not on the cost split list, such as a player who left before the late time, answers 404
         *     `member-not-found`; a player who has a spot answers 409 `not-a-late-leaver`.
         */
        put: operations["setLateLeaverInSplit"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/payment-requests": {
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
         * Send payment requests
         * @description "Send payment requests". Every player with an account who is in the split (`CostSplitPlayer.inSplit`) and has
         *     not paid gets a request with the share and the
         *     method, as a `payment_request` notification, and the game's chat gets the `payment_requested` system message.
         *     The organiser and friends added by name get none. Sending again answers 409 `requests-already-sent`: the next
         *     step is a reminder. Without a price, 409 `price-not-set`.
         */
        post: operations["sendPaymentRequests"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/payment-reminders": {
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
         * Send a reminder
         * @description "Send a reminder", once requests were sent. Only players with an account who are in the split and have not paid
         *     get it, as a `payment_reminder` notification with the current share, and those who paid less than the share
         *     now, with what is missing; someone who joined after the requests,
         *     or a late leaver included after them, gets their request now. The chat gets the `payment_reminder` system message. Before any request, 409 `requests-not-sent`.
         */
        post: operations["sendPaymentReminder"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/my-payment": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        /**
         * My payment request for a game
         * @description What a player owes for a game, with the organiser's Revolut link or IBAN. The payment details appear only here,
         *     to the player the request is for, never in public views. 204 when I am in the game and have no request, 404
         *     `payment-not-found` for anyone else.
         */
        get: operations["getMyPayment"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/feed": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The Home feed
         * @description Achievements (decision D10): mine, and those of the people I played with, that is, people with an account who
         *     were accepted in the same game as me, a game that has started and was not cancelled. Newest first.
         *     - An achievement is a badge someone earned. Its sport is the sport of the game that earned it; badges earned
         *       before the feed existed have none.
         *     - With `sportId` set, only that sport's items and the items with no sport, as the main sport filters Home.
         *     - Other players appear by first name only.
         */
        get: operations["listFeed"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/feed/games": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Open games that match my profile
         * @description For the feed (decision D10), by the same rules as Find a match (D7):
         *     - one of my sports, in my city;
         *     - my level for that sport is inside the game's level range; with no level for it, Beginner games only;
         *     - open to everyone, scheduled, still ahead, with a free spot open to the public;
         *     - not a game I organise, asked to join or joined.
         *
         *     Sorted by start time, soonest first. "Find one later" games have no start time yet and are left out.
         */
        get: operations["listFeedGames"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/feed/{itemId}/cheer": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                itemId: string;
            };
            cookie?: never;
        };
        get?: never;
        /**
         * Cheer an item
         * @description Cheering twice counts once. Only items in my feed can be cheered.
         */
        put: operations["cheerFeedItem"];
        post?: never;
        /**
         * Take a cheer back
         * @description Taking back a cheer I never gave changes nothing.
         */
        delete: operations["uncheerFeedItem"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/groups": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Create a group
         * @description "New group" (F1): name, sport and city. The organiser is its first member. The link join choice and the
         *     sign-up settings are optional; left out, they take these defaults:
         *     - `linkJoin: approval` (D2);
         *     - `rule: first_come`, `lastAfterLateCancel: false`;
         *     - sign-up opens 2 days before at 18:00, closes the day before at 20:00, and cancelling is late after the
         *       day before at 22:00;
         *     - `waveMinutes: 60`, `lastWave: nobody`;
         *     - no `minPlayers`.
         */
        post: operations["createGroup"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/groups": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My groups
         * @description "Your groups" in the Games tab: the groups I organise (`myRole: organiser`) and the groups I am a member of
         *     (`myRole: member`), organised ones first, then by name. Requests and invitations not answered yet are left
         *     out. A short list, never paged.
         */
        get: operations["listMyGroups"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/groups/{groupId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        /**
         * A group
         * @description The group sheet. Visible to its members and to someone with an invitation not answered yet (`myRole:
         *     invited`, who sees it to accept or decline). To anyone else it does not exist (404 `group-not-found`).
         *     `code`, `inviteLink` and `waitingRequests` are filled only for the organiser. The members are listed by
         *     `listGroupMembers`.
         */
        get: operations["getGroup"];
        put?: never;
        post?: never;
        /**
         * Delete a group
         * @description Organiser only. The group's series end (`status: ended`) and create no more games; games already created stay,
         *     as ordinary games of their organiser. The other members are told with a `removed_from_game` notification.
         */
        delete: operations["deleteGroup"];
        options?: never;
        head?: never;
        /**
         * Edit a group
         * @description Organiser only. Only the fields sent change. `signUp` is replaced as a whole: send every field of it.
         *     The sport cannot change, because the group's games are of that sport.
         *
         *     New sign-up settings apply from the next game of the group whose sign-up has not opened yet. The times must
         *     be in order (see `SignUpSettings`); a change that puts `lateAfter` at or after the start of one of the group's
         *     repeating games is refused as a validation error on `signUp.lateAfter`. Fewer subgroups take members out of
         *     the subgroups that no longer exist.
         */
        patch: operations["updateGroup"];
        trace?: never;
    };
    "/api/v1/groups/{groupId}/members": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        /**
         * A group's members
         * @description Members only. Each member by first name, initial and level in the group's sport, plus their priority
         *     subgroup when the rule is `rotation`. Never contact details, last names or coordinates. The organiser first,
         *     then by first name. The organiser also gets the requests waiting ("Want to join"); for members `requests`
         *     is `null`. Not paged: a group has at most 100 members.
         */
        get: operations["listGroupMembers"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/groups/{groupId}/members/{memberId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
                /** @description A membership in the group (a member, a request or an invitation), not a user id. */
                memberId: components["parameters"]["GroupMemberId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Remove a member
         * @description Organiser only. The person keeps their spot in games whose list is already decided, and gets no new sign-ups.
         *     Asking to join again through the link answers 409 `request-declined`. A 404 with type `member-not-found`
         *     means the member is not in this group.
         */
        delete: operations["removeGroupMember"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/groups/{groupId}/members/{memberId}/accept": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
                /** @description A membership in the group (a member, a request or an invitation), not a user id. */
                memberId: components["parameters"]["GroupMemberId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Accept a request to join the group
         * @description Organiser only. The person becomes a member and gets `group_request_accepted`. 409 `not-a-request` when the
         *     member is not a waiting request.
         */
        post: operations["acceptGroupJoinRequest"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/groups/{groupId}/members/{memberId}/decline": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
                /** @description A membership in the group (a member, a request or an invitation), not a user id. */
                memberId: components["parameters"]["GroupMemberId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Decline a request to join the group
         * @description Organiser only. The person is not told by a notification; the group's link page shows them a plain message.
         *     Asking again answers 409 `request-declined`. 409 `not-a-request` when the member is not a waiting request.
         */
        post: operations["declineGroupJoinRequest"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/groups/{groupId}/subgroups": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        get?: never;
        /**
         * Put members into priority subgroups
         * @description Organiser only, for the `rotation` rule. Replaces the whole list: members left out have no subgroup and come
         *     last at each close. Every subgroup must be one of the group's (`signUp.subgroupCount`); a group whose rule is
         *     not `rotation`, or a member who is not in the group, answers a validation error.
         */
        put: operations["setGroupSubgroups"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/groups/{groupId}/my-membership": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Leave a group, or take back my request
         * @description A member leaves; a pending request is cancelled. A member who leaves keeps their spot in games whose list is
         *     already decided, and gets no new sign-ups. They can ask to join again through the link. The organiser cannot
         *     leave; they delete the group instead.
         */
        delete: operations["leaveGroup"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/groups/{groupId}/invitations": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Invite someone I played with
         * @description Organiser only. "Add from people you played with": the person must be in my `listPlayedWith`, otherwise it is
         *     a validation error on `userId`. Someone I blocked, or who blocked me (`blockPlayer`), gets the same
         *     validation error and no invitation, so the organiser cannot tell. They get `group_invitation` and accept or
         *     decline it; until then they are not a member. 409 `already-member` when they are a member, have asked to join
         *     or are already invited, and `request-declined` when I declined or removed them before.
         */
        post: operations["inviteToGroup"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/groups/{groupId}/invitation/accept": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Accept an invitation to a group
         * @description The invited person becomes a member, whatever the group's `linkJoin`. 404 `invitation-not-found` when I have
         *     no invitation to this group waiting.
         */
        post: operations["acceptGroupInvitation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/groups/{groupId}/invitation/decline": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Decline an invitation to a group
         * @description The invitation is gone and the group no longer exists for me. The organiser is not told. 404
         *     `invitation-not-found` when I have no invitation to this group waiting.
         */
        post: operations["declineGroupInvitation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/public/group-invites/{code}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /**
                 * @description The code at the end of the group's link, for example `V6MR` in `courtal.app/j/V6MR`. Case does not matter,
                 *     because people type links by hand.
                 */
                code: components["parameters"]["GroupInviteCode"];
            };
            cookie?: never;
        };
        /**
         * The group link's page
         * @description What the person who opens the group's link may see: the group's name, sport, city and the organiser's first
         *     name. Never the members, not even how many there are. Works without an account. When the request is signed
         *     in, `myStatus` says where the viewer stands. Someone the organiser blocked, or who blocked the organiser
         *     (`blockPlayer`), gets 404 `group-invite-not-found`, as if the group did not exist.
         */
        get: operations["getGroupInvite"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/group-invites/{code}/join": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /**
                 * @description The code at the end of the group's link, for example `V6MR` in `courtal.app/j/V6MR`. Case does not matter,
                 *     because people type links by hand.
                 */
                code: components["parameters"]["GroupInviteCode"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Join a group from its link
         * @description Needs an account (D2): a signed-out visitor signs up or signs in first, then comes back to the link's page.
         *     - With `linkJoin: approval` (the default), it is a request the organiser accepts or declines (`status:
         *       requested`), and the organiser gets `group_join_request`.
         *     - With `linkJoin: instant`, the person is a member straight away (`status: member`).
         *     - Someone with an invitation waiting becomes a member straight away.
         *
         *     409 `already-member` when the person is a member or has asked already; `request-declined` when the organiser
         *     declined or removed them. Someone the organiser blocked, or who blocked the organiser (`blockPlayer`), gets 404
         *     `group-invite-not-found`.
         */
        post: operations["joinGroupFromInvite"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/groups/{groupId}/unpaid": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        /**
         * What each member has not paid
         * @description "Not paid yet" on the group sheet (F5). Organiser only. For each member, the group's games with a payment
         *     request they have not paid, the amount of each and their total. Members who owe nothing are left out. To mark
         *     one Paid, use `setPlayerPaid` with the game's `gameId` and `membershipId`. Courtal never moves money (D9).
         */
        get: operations["getGroupUnpaid"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/sign-up": {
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
         * Sign up for a game of my group
         * @description "I'm in" (F3). For members of the game's group, from `opensAt` until the game starts. With positions on,
         *     send one of the positions the game uses (its `openPositions`, also one with no free spot left, where you wait
         *     among its reserves); any other position is a validation error. With positions off, `positionId` is `null`.
         *     - Before `closesAt`, my status is `signed_up` until the list is decided, then `accepted` or `reserve`. With
         *       `first_come`, or for the subgroup with priority under `rotation`, a free spot is mine at once (`accepted`).
         *     - After `closesAt`, I go to the end of the reserves, or take a free spot straight away if there is one.
         *     - Signing up again changes my position; after "Not this week" it is a new sign-up.
         *
         *     Answers 403 `not-a-member` for someone not in the group, and 409 `sign-up-not-open` before `opensAt`.
         */
        post: operations["signUpForGame"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/play-anyway": {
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
         * Play anyway, below the minimum
         * @description The organiser's answer to `not_enough_players`: the game goes ahead with the players it has. The game's
         *     `signUp.belowMinimum` becomes `playing`, and the question is not asked again. The players are not told,
         *     because nothing changes for them. The other answer is `cancelGame`.
         *
         *     Answering again when it is already `playing` changes nothing and answers 200. Answers 409
         *     `not-below-minimum` when `signUp.belowMinimum` is `null`. Someone who is not the organiser gets 404, as for
         *     the organiser's list.
         */
        post: operations["playAnyway"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/not-this-week": {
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
         * Not this week
         * @description "Not this week" for a game of my group: my status becomes `declined_week`, and I am not offered this game's
         *     free spots. I can change my answer with `signUpForGame`. If I had signed up, or had a place among the reserves
         *     or a spot, it is leaving the game (`leaveGame` does the same): I move to the organiser's `left` list; with a
         *     spot after `lateAfter` it counts as a late cancellation, and the spot goes to a replacement.
         */
        post: operations["declineThisWeek"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/sign-ups": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
            };
            cookie?: never;
        };
        /**
         * The organiser's list for a game of a group
         * @description Organiser only; to anyone else the game does not exist. "Playing" and "Reserves" in order, each with the
         *     reason for the place, then who left, who said "Not this week" and who has not answered. Every member of the
         *     group is in exactly one of these lists. Before `closesAt` the list is provisional. Also the free spots and the
         *     replacements. The empty state's "Share invite" shares the group's link (`Group.inviteLink`).
         *
         *     The reasons, late cancellations and attendance are visible to the organiser only. A player sees only their
         *     own status, place and reason, in the game sheet (`GameDetail.signUp`). 409 `not-a-group-game` for a game
         *     that is not linked to a group.
         */
        get: operations["getSignUpList"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/sign-ups/{membershipId}/move": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
                membershipId: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Move a player to playing or to the reserves
         * @description Organiser only, any time before the game starts. The move wins over the rule and shows as
         *     `moved_by_organiser` ("Moved by you"). Moving to playing needs a free spot (of the position, with positions
         *     on): move someone to the reserves first, or get 409 `position-full` or `game-full`. A player moved to the
         *     reserves goes first among them, and their spot goes to a replacement when the list is already decided.
         */
        post: operations["moveSignUp"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/replacements": {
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
         * Find a replacement for a free spot
         * @description Organiser only (F4). Starts the waves for one free spot, as happens by itself when a spot opens after
         *     `closesAt`:
         *     1. the game's reserves;
         *     2. after `waveMinutes` with no taker, the group's members who did not say "Not this week";
         *     3. after another `waveMinutes`, the group's `lastWave`: nobody (the organiser is told), the members of
         *        another of the organiser's groups, or the public list for that position, always with approval (D2).
         *
         *     Everyone in a wave gets `spot_offer`; the first to take it gets the spot. When fewer than two waves of time
         *     are left before the game, the remaining waves go out together. 409 `no-free-spot` when the position has no
         *     free spot left in `SignUpList.openPositions` (spots with a replacement running are not counted there).
         */
        post: operations["startReplacement"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/spot-offers": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Spots offered to me
         * @description The spots I can take now, soonest game first. An offer leaves the list when someone takes the spot, when it
         *     expires or when the game starts. A short list, never paged. The game sheet carries the same offers for one
         *     game (`GameDetail.mySpotOffers`).
         */
        get: operations["listMySpotOffers"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/spot-offers/{offerId}/take": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
                offerId: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Take an offered spot
         * @description "Take the spot". The first person to take it gets it (`accepted`) and joins the game's chat; everyone else in
         *     the waves gets `spot_filled`. When two people take it at the same moment, exactly one wins and the other gets
         *     409 `offer-taken`. An offer lasts until the game starts, also after the next wave gets it: 409 `offer-expired`
         *     only once the game has started. 404 `offer-not-found` when the offer was never made to me.
         */
        post: operations["takeSpotOffer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/games/{gameId}/attendance/{membershipId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
                membershipId: string;
            };
            cookie?: never;
        };
        get?: never;
        /**
         * Mark whether a player came
         * @description Organiser only; to anyone else the game does not exist. Works for every game, in a group or not, from the
         *     game's start until 30 days after it (409 `attendance-not-open` otherwise). From the start, every player with
         *     a spot is `came` until the organiser changes it. `late_cancel` is set by the backend when a player leaves
         *     after the group's `lateAfter`, or less than `lateCancelHours` before the start of a game outside a group;
         *     the organiser can change it, for example when the player found their own
         *     replacement. A membership that is not a player of this game answers 404 `member-not-found`.
         */
        put: operations["setAttendance"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/whatsapp/webhook": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Answer Meta's check of the webhook address
         * @description Meta calls this once, when the address is set in the app's WhatsApp settings. When `hub.mode` is `subscribe`
         *     and `hub.verify_token` matches the server's `WHATSAPP_VERIFY_TOKEN`, the answer is `hub.challenge`, as is.
         */
        get: operations["verifyWhatsAppWebhook"];
        put?: never;
        /**
         * Receive what Meta sends about Courtal's WhatsApp number
         * @description Messages from players, and the delivery status of the bot's own messages, in Meta's webhook format
         *     ([WhatsApp Cloud API webhooks](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview)).
         *
         *     - **Signature:** `X-Hub-Signature-256` is `sha256=` and the hex HMAC-SHA256 of the raw body with the app
         *       secret (`WHATSAPP_APP_SECRET`). Anything else gets `401` and is not read.
         *     - **Answer at once:** the answer is `200` as soon as the signature checks out; the message is handled in the
         *       background, because Meta sends again what is not answered quickly.
         *     - **Repeats:** Meta may send the same message more than once; a message id that was already handled is
         *       skipped.
         */
        post: operations["receiveWhatsAppWebhook"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/venue": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My venue, with everything the calendar's screens need
         * @description The signed-in admin's venue: its courts, opening hours, closed days, booking rules and WhatsApp switch. The
         *     screens load it once, after signing in. A venue with no courts yet opens on "The very first court".
         *
         *     An account that manages no venue gets `403` `not-a-venue-admin`, here and from every other call for admins.
         */
        get: operations["getMyManagedVenue"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/schedule": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The bookings and blocked times of a day or a week
         * @description The day view asks for one day and every court; the week view for seven days and one court. Everything that
         *     is on those days in `Europe/Bucharest`, also in part, is in the answer, without paging: a booking past
         *     midnight is on both its days. Cancelled bookings are left out.
         *
         *     The screens ask again every 30 seconds while they are open, so WhatsApp bookings appear by themselves.
         */
        get: operations["getSchedule"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/bookings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Add a booking
         * @description A booking the admin adds by hand, for example while on the phone. It is confirmed at once.
         *
         *     - **What an admin may go past:** opening hours, closed days and the venue's booking rules, which are for
         *       players. The booking can start earlier today, but not on a day before today.
         *     - **What nobody may go past:** a court holds one booking or block at a time, else `409` `slot-taken`. One may
         *       start exactly when the other ends.
         *     - **The price** follows the venue's prices (`PUT /api/v1/management/prices`) for that court, day and hours, and
         *       the court's own price per hour for any time they leave out. It is rounded up to the whole leu.
         *     - **Trying again** after an answer that never arrived is safe: the very same booking, sent again within ten
         *       minutes, answers with the one that was saved. The same goes for blocked times.
         */
        post: operations["createCourtBooking"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/bookings/weeks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * See which weeks are free
         * @description For a booking that repeats every week, before it is saved or changed: each week, and whether the court is free
         *     and open then. Nothing is saved. The bookings that would move along do not count as taking the court. For a
         *     booking that is there already, also what was collected for each, for when they are cancelled.
         */
        post: operations["checkBookingWeeks"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/bookings/weekly": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Add a booking that repeats every week
         * @description Saves a booking for each week, all or none, by the rules of `POST /api/v1/management/bookings`. Each has its
         *     own price, and can later be moved, paid or cancelled on its own.
         *
         *     A week that is taken and not in `skip` is `409` `slot-taken`, and nothing is saved: check the weeks again.
         */
        post: operations["createWeeklyBookings"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/bookings/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Find a booking by name or phone
         * @description "Caută un nume". Finds a part of the name, with or without diacritics and capitals ("muresan" finds
         *     "Mureșan"), or of the phone number, with or without spaces and the country code ("0700 000" finds
         *     "+40700000124").
         *
         *     Bookings that have not ended come first, soonest first, then the cancelled ones among them, and then the past
         *     ones, newest first. A cancelled booking has the `status` `cancelled`.
         *
         *     The text is in the body, never in the address, because it can be a phone number.
         */
        post: operations["searchCourtBookings"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/bookings/{bookingId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["CourtBookingId"];
            };
            cookie?: never;
        };
        /**
         * One booking as it is now
         * @description Also when it is cancelled, or on another day than the ones on the screen: for a booking that somebody else moved
         *     away while it was open.
         */
        get: operations["getCourtBooking"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Change a booking, or mark it
         * @description Everything on the booking can change, also after it has passed. "Încasat numerar" sends only `paidWith`, and "Nu a
         *     venit" only `noShow`, next to the `version`.
         *
         *     - **Two admins at once:** `version` is the one on the booking the admin was looking at. When the booking has
         *       changed since, the answer is `409` `booking-changed` and nothing is saved: load the schedule again.
         *     - **Moving it** to another court or time follows the same rules as adding one.
         *     - **The price** is worked out again only when the court, the time or the length changes, or when another phone
         *       number makes it a member's or no longer one, at the venue's prices of today. The staff's own `priceRon` stays
         *       until they change it, or go back with `usualPrice`, which also looks again whether the customer is a member.
         *     - **The money:** `collected` stays when the price changes, so a paid booking made longer is not `paid` until the
         *       difference comes in with `paidWith`, or with `paid`. `gaveBack` says that the player has back what is above the price.
         *     - **A WhatsApp booking:** the player gets a message when the court, the start or the length changes, and none
         *       for anything else.
         *     - **A booking that repeats:** with `following`, the next weeks change too, by as many days and to the same local
         *       time. `paid` and `noShow` are only ever about this one. All or none are saved: when one of those weeks is
         *       taken and not in `skip`, the answer is `409` `slot-taken`.
         */
        patch: operations["updateCourtBooking"];
        trace?: never;
    };
    "/api/v1/management/bookings/{bookingId}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["CourtBookingId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cancel a booking
         * @description Frees the court at once: the screen asks first. The player of a WhatsApp booking gets a
         *     message. Cancelling a booking that is already cancelled is fine, whatever its `version`.
         *     With `following`, the next weeks of a booking that repeats are cancelled too.
         */
        post: operations["cancelCourtBooking"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/bookings/{bookingId}/restore": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["CourtBookingId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Bring a cancelled booking back
         * @description As it was, at the same price, while its court is still free and its day has not passed. Its player hears it,
         *     as with any other change. Bringing back one that is not cancelled is fine, whatever its `version`.
         */
        post: operations["restoreCourtBooking"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/bookings/{bookingId}/restore-following": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["CourtBookingId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Bring back a cancelled booking with the next weeks
         * @description As `restoreCourtBooking`, also for the next bookings of its series that were cancelled together with it
         *     (`nextCancelled`). Those whose court is taken now stay cancelled, and their days are in `taken`.
         */
        post: operations["restoreWeeklyBookings"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/player-changes/seen": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Say that what players did was seen
         * @description Takes them out of the schedule's `playerChanges`, for everyone at the venue. Something the player did after
         *     `at` stays.
         */
        post: operations["playerChangesSeen"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/bookings/{bookingId}/called": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["CourtBookingId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Say that the player was called
         * @description Takes the booking out of the schedule's `playersToCall`. Fine when it is not in there.
         */
        post: operations["playerWasCalled"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/blocks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Block a time on a court
         * @description Nobody can book the court then. It follows the same rules as adding a booking: never over a booking or
         *     another block (`409` `slot-taken`), and not on a day before today.
         */
        post: operations["createCourtBlock"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/blocks/series/check": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * See which times of a repeating block are free
         * @description Nothing is saved. For the screen to list the days it could not take.
         */
        post: operations["checkBlockSeries"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/blocks/series": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Block a time on several courts or days
         * @description For a tournament over several days, or a lesson every week. A booking is never covered: the free time around it
         *     is blocked, in parts, and what holds the court comes back in `taken`. At most 500 courts and days at once.
         */
        post: operations["createBlockSeries"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/blocks/{blockId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                blockId: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Open a blocked time again
         * @description "Deblochează". The court can be booked again at once. A block saved in parts around bookings opens whole, on
         *     that court and day.
         */
        delete: operations["deleteCourtBlock"];
        options?: never;
        head?: never;
        /**
         * Change a blocked time
         * @description The reason, the court or the time. `version` works as it does for a booking.
         */
        patch: operations["updateCourtBlock"];
        trace?: never;
    };
    "/api/v1/management/courts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Add a court
         * @description Goes last in the venue's order and can be booked at once. "Adaugă teren" sends the last court's values with
         *     the next name; taking it back with "Renunță" is `deleteManagedCourt`.
         */
        post: operations["createManagedCourt"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/courts/{courtId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                courtId: string;
            };
            cookie?: never;
        };
        get?: never;
        /**
         * Save a court
         * @description Replaces the whole row. Bookings already made keep their price, their sport and their time, also when the
         *     court's new hours leave them outside: those are in the answer, so the screen can show them.
         */
        put: operations["updateManagedCourt"];
        post?: never;
        /**
         * Take a court out
         * @description The court is hidden and can no longer be booked; its past bookings stay. With bookings that have not ended it
         *     is refused, with how many there are: move or cancel them first. Blocked times do not stop it.
         */
        delete: operations["deleteManagedCourt"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/court-order": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Change the order of the courts
         * @description The order of the columns in the calendar, and the order in which WhatsApp bookings take a free court. The list
         *     has every court of the venue exactly once, else `400`.
         */
        put: operations["setCourtOrder"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/app-bookings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Let players book in the Courtal app, or stop it
         * @description Off for a new venue: turn it on once the bookings the venue already has are in the calendar, or courts get
         *     booked twice. While it is off, the app does not offer the venue's courts. Bookings already made stay, and
         *     their players can still cancel them. A venue that is not in Courtal's list (`courtalVenueId`) never shows in
         *     the app.
         */
        put: operations["setManagedVenueAppBookings"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/about": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Say what players should know about the venue
         * @description A short text in the venue's own words, such as parking, changing rooms and rackets to rent. The WhatsApp bot
         *     answers players' questions with it, in their language.
         */
        put: operations["setManagedVenueAbout"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/members": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The venue's members
         * @description Customers with a membership ("abonament"), by name, also those whose membership has ended. Only the venue's
         *     admins ever see who is a member.
         */
        get: operations["getCourtMembers"];
        put?: never;
        /**
         * Add a member
         * @description From then on, a booking with this phone number costs the member's price when the membership is valid on the
         *     day it starts, whether an admin, the WhatsApp bot or the player in the app makes it. Bookings already made
         *     keep their price.
         */
        post: operations["addCourtMember"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/members/{memberId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                memberId: string;
            };
            cookie?: never;
        };
        get?: never;
        /**
         * Change a member
         * @description Replaces the whole row. Renew a membership, or end it early, with its last day. Bookings already made keep
         *     their price.
         */
        put: operations["updateCourtMember"];
        post?: never;
        /**
         * Delete a member
         * @description For one added by mistake, or who asks for their data to be deleted. Their bookings stay.
         */
        delete: operations["deleteCourtMember"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/member-prices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * The bookings a membership changed the price of
         * @description After a membership began, was renewed or ended: how many coming bookings of these phone numbers were made at a
         *     price that is no longer theirs. With `change`, they get the price of today's membership. Those with something
         *     collected, or with a price of the staff's own, are never counted nor changed.
         */
        post: operations["checkMemberPrices"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/prices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Set the venue's prices by hour, day and season
         * @description Replaces all of them. For each part of a booking, the first price in the list that covers its court, day and
         *     hour counts, plus the first extra that does. A time no price covers costs the court's own `pricePerHourRon`.
         *     Bookings already made keep their price. With the `version` they were read with, prices that someone else changed
         *     in the meantime are not replaced.
         */
        put: operations["setManagedPrices"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/opening-hours": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Set the venue's opening hours
         * @description For every court without hours of its own. Bookings already made stay, also when the new hours leave them
         *     outside: those are in the answer, so the screen can show them.
         */
        put: operations["setOpeningHours"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/closed-days": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Close the venue or one court for a day, or for several in a row
         * @description Players cannot book on those days. Bookings already made stay and are in the answer. Closing a day that is
         *     already closed, for the same court or the whole venue, keeps one entry with the new reason.
         */
        post: operations["addClosedDay"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/closed-days/reopen": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Open several closed days again
         * @description All of them at once. Days that are open already, or are not this venue's, change nothing.
         */
        post: operations["reopenClosedDays"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/closed-days/{closedDayId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                closedDayId: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Open a closed day again */
        delete: operations["deleteClosedDay"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/booking-rules": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Set the rules for players' bookings
         * @description What players can book through WhatsApp. They never limit an admin, and never touch bookings already made.
         */
        put: operations["setBookingRules"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/whatsapp": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Turn WhatsApp bookings on or off
         * @description While it is off, the bot does not know the venue. Bookings already made stay, and their players still hear
         *     when the venue changes or cancels them.
         */
        put: operations["setManagedVenueWhatsApp"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/activity": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * How many signed-in people use Courtal, now and each day
         * @description For the team's dashboard (COURTAL-257). Only signed-in users are counted: someone is active on a day
         *     (Europe/Bucharest) when they make a request while signed in. Counts only: no names, emails or ids.
         *     Only for the team (the `TEAM_EMAILS` setting); anyone else gets 403.
         */
        get: operations["getActivity"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/venues": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The team's list of venues and their admins
         * @description Newest first. Only for the team (the `TEAM_EMAILS` setting); anyone else gets 403.
         */
        get: operations["listManagedVenues"];
        put?: never;
        /**
         * Add a venue and its first admin
         * @description Only for the team; anyone else gets 403. Nobody can sign up to the calendar by themselves: the team adds a
         *     venue when it signs with one.
         *
         *     The venue starts open from 07:00 to 23:00 every day, with the default booking rules, WhatsApp off and no
         *     courts. The admin is added as `addVenueAdmin` describes. When the admin cannot be added, the venue is not
         *     added either.
         */
        post: operations["createManagedVenue"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/venues/{venueId}/admins": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A venue that uses the calendar, from the team's list. */
                venueId: components["parameters"]["ManagedVenueId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Add an admin to a venue
         * @description Only for the team; anyone else gets 403. A venue can have several admins, all with the same rights. One
         *     person manages one venue.
         *
         *     - **No Courtal account with this email:** one is made, `status` is `invited`, and an email goes out with a
         *       link to choose a password. The link works once, for 7 days. It opens `/reset-password?token=...` on the
         *       calendar's address, and that page uses `POST /api/v1/auth/password-reset/confirm` as it is.
         *     - **An account already:** it keeps its name, its password and everything in the Courtal app, and is only
         *       linked to the venue. `status` is `active` and the email says so, with a link to the calendar.
         */
        post: operations["addVenueAdmin"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/venues/{venueId}/admins/{adminId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A venue that uses the calendar, from the team's list. */
                venueId: components["parameters"]["ManagedVenueId"];
                /** @description The admin's link to the venue (`VenueAdmin.id`), not a user id. */
                adminId: components["parameters"]["VenueAdminId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Remove an admin from a venue
         * @description Only for the team; anyone else gets 403. The calendar stops answering them at once, and an invitation not used
         *     yet stops working. Their Courtal account and the venue's bookings stay.
         */
        delete: operations["removeVenueAdmin"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/venues/{venueId}/admins/{adminId}/invite": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A venue that uses the calendar, from the team's list. */
                venueId: components["parameters"]["ManagedVenueId"];
                /** @description The admin's link to the venue (`VenueAdmin.id`), not a user id. */
                adminId: components["parameters"]["VenueAdminId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Send an admin's invitation again
         * @description Only for the team; anyone else gets 403. Sends a new link for 7 days, and the old one stops working. Someone
         *     who already chose a password gets `409`: they use "forgot password" instead.
         */
        post: operations["inviteVenueAdminAgain"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/venues/{venueId}/anonymise": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A venue that uses the calendar, from the team's list. */
                venueId: components["parameters"]["ManagedVenueId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Delete the names and phones of all customers of a venue
         * @description Only for the team; anyone else gets 403. Every booking of the venue loses its customer's name and phone and
         *     keeps the rest, and its members are deleted. It cannot be undone.
         */
        post: operations["anonymiseVenueCustomers"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/management/customers/anonymise": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Delete a customer's name and phone
         * @description Only for the team; anyone else gets 403. For someone who asks Courtal to delete their data: every booking with
         *     this phone number, at every venue, loses the name and the phone and keeps the rest, and their memberships
         *     are deleted. It cannot be undone.
         */
        post: operations["anonymiseCustomer"];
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
        /**
         * Format: uri-reference
         * @description The address of a person's photo on this API, for example
         *     `/api/v1/players/5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4/photo?v=8f14e45f`. It needs the same sign-in as every
         *     other call and changes with every new photo. `null` when they have no photo or when I may not see it: show the
         *     initial.
         *
         *     Who sees a photo (decision D29, Q3): the person themselves, people with a spot in the same game (the organiser
         *     included, and also after the game), and the organiser of a game the person asked to join, while the request
         *     waits. It is `null` for everyone else, such as someone looking at an open game they are not in.
         * @example /api/v1/players/5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4/photo?v=8f14e45f
         */
        AvatarUrl: string | null;
        PhotoForm: {
            /**
             * Format: binary
             * @description JPEG or PNG, at most 5 MB.
             */
            photo: string;
        };
        /** @description Who wrote a message. First name only. In a bug report's `reporter`, `avatarUrl` is always `null`. */
        ChatPerson: {
            /**
             * Format: uuid
             * @description `null` once the person deleted their account.
             */
            userId: string | null;
            firstName: string;
            initial: string;
            avatarUrl: components["schemas"]["AvatarUrl"];
        };
        /**
         * @description What a system message says. Clients write the text in the viewer's language, with the prototype's wording:
         *     - `chat_opened`: to the organiser, "Group chat for your game. It closes when the game ends."; to everyone else,
         *       "You joined the group chat. It closes when the game ends."
         *     - `payment_requested`: "Payment requests sent." (COURTAL-93; the details are in each player's request)
         *     - `payment_reminder`: "Payment reminder sent to who has not paid."
         *     - `player_left`: "{name} left", so the group sees a spot opened. Also when the organiser removes a player,
         *       without saying so. `{name}` is the message's `about`.
         *     - `player_joined`: "{name} joined", when a player gets a spot, from the link or by being accepted. `{name}` is
         *       the message's `about`.
         * @enum {string}
         */
        ChatSystemKey: "chat_opened" | "payment_requested" | "payment_reminder" | "player_left" | "player_joined";
        ChatMessage: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            chatId: string;
            /** @enum {string} */
            kind: "text" | "system";
            /** @description For `system` messages; `null` for `text`. */
            systemKey: components["schemas"]["ChatSystemKey"] | null;
            /** @description `null` for system messages. Your own messages carry your `userId`: show them on the right. */
            sender: components["schemas"]["ChatPerson"] | null;
            /** @description What the person wrote; `null` for system messages. */
            text: string | null;
            /**
             * @description Only on `player_left` and `player_joined` system messages: the player the message is about, by first name.
             *     Left out on every other message.
             */
            about?: components["schemas"]["ChatPerson"];
            /** Format: date-time */
            sentAt: string;
        };
        ChatMessagesPage: {
            /** @description Newest first. */
            items: components["schemas"]["ChatMessage"][];
            nextCursor: string | null;
        };
        SendChatMessageRequest: {
            /** @description Leading and trailing spaces are trimmed; a message of only spaces is a 400. */
            text: string;
            /**
             * Format: uuid
             * @description A new key for each message, and the same one when repeating a request that got no answer. A key already
             *     used in this chat gives back the message sent with it.
             */
            requestKey?: string | null;
        };
        /** @description The chat screen's header. */
        Chat: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            gameId: string;
            /** @description The game's title in the user's language. */
            title: string;
            /** @description For the sport image. */
            sportId: string;
            /**
             * Format: date-time
             * @description `null` for a Find one later game whose time is not set.
             */
            startsAt: string | null;
            /** @description The organiser and accepted players, for "{n} players, until the game ends". */
            playerCount: number;
            /** @description True when the viewer organises the game. */
            organiser: boolean;
            /**
             * @description True once the chat has closed: messages can be read but not sent. Decision D6 (COURTAL-20): a chat
             *     closes when its game ends or is cancelled, and is deleted one year after the game ends.
             */
            readOnly: boolean;
            /**
             * Format: date-time
             * @description When the chat becomes (or became) read-only, the game's end; `null` while the time is not set.
             */
            closesAt: string | null;
            unread: boolean;
        };
        /** @description A row of the Chats inbox. */
        ChatSummary: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            gameId: string;
            title: string;
            sportId: string;
            /**
             * Format: date-time
             * @description For the day shown on the row.
             */
            startsAt: string | null;
            lastMessage: components["schemas"]["ChatMessage"] | null;
            /** @description The green dot. */
            unread: boolean;
            readOnly: boolean;
        };
        ChatsPage: {
            items: components["schemas"]["ChatSummary"][];
            nextCursor: string | null;
            /** @description Chats with unread messages. */
            unreadCount: number;
        };
        /**
         * @description The body of every frame pushed on a chat's topic over the live connection (see `CHAT.md`). No REST endpoint
         *     returns it; it is here so clients can generate its type.
         *     - `message`: a new message, in `message`.
         *     - `closed`: the chat became read-only; `message` is `null`.
         */
        ChatEvent: {
            /** @enum {string} */
            type: "message" | "closed";
            /** Format: uuid */
            chatId: string;
            message: components["schemas"]["ChatMessage"] | null;
        };
        /**
         * @description A request stays `open` until the person cancels it.
         * @enum {string}
         */
        MatchRequestStatus: "open" | "cancelled";
        /**
         * @description How far the player will go, from the Find a match sheet.
         * @enum {integer}
         */
        DistanceKm: 3 | 5 | 10;
        /** @description A place on the map, in WGS 84 degrees. */
        Point: {
            /** Format: double */
            lat: number;
            /** Format: double */
            lng: number;
        };
        /** @description The hours someone can play on one day, with "Per day" on. */
        DayHours: {
            /** Format: date */
            day: string;
            /**
             * @description Start hours from the hour grid, 8 to 22 (the seed's `HOURS`); 19 means 19:00-20:00. At least one, no
             *     repeats.
             */
            hours: number[];
        };
        /**
         * @description What the Find a match sheet sends. Times come one of two ways, as `perDay` says:
         *     - `perDay` false: `timeWindowIds` has at least one window and applies to every day in `days`;
         *       `hoursByDay` is empty.
         *     - `perDay` true: `hoursByDay` has one entry for each day in `days`, and `timeWindowIds` is empty.
         *
         *     Anything else is a 400 on the field that is wrong.
         *
         *     The request has no level of its own: matching uses the player's level for the sport (D7).
         */
        MatchRequestInput: {
            sportId: string;
            /**
             * @deprecated
             * @description Ignored. The sheet sent a level before D7 changed on 2026-12-14; it is still accepted so that sheet
             *     keeps working, and goes away with COURTAL-129.
             */
            levelId?: components["schemas"]["LevelId"];
            cityId: string;
            distanceKm: components["schemas"]["DistanceKm"];
            /**
             * @description The device's location, which the sheet asks for every time (D7). The distance is measured from it.
             *     `null` when the player refused: the distance is then not used and games match on the city.
             */
            near: components["schemas"]["Point"] | null;
            /** @description Real dates in Europe/Bucharest, from today to 6 days ahead ("Every day" sends all seven). No repeats. */
            days: string[];
            /** @description The "Per day" switch. */
            perDay: boolean;
            /** @description No repeats. */
            timeWindowIds: components["schemas"]["TimeWindowId"][];
            /** @description One entry per day, in any order. */
            hoursByDay: components["schemas"]["DayHours"][];
        };
        MatchRequest: {
            /** Format: uuid */
            id: string;
            status: components["schemas"]["MatchRequestStatus"];
            sportId: string;
            /**
             * @description My level for the request's sport now (D24), which decides the games that match. `null` when I have
             *     none: I show as unleveled and only Beginner games match me until I take the sport's survey (D7).
             */
            level: number | null;
            cityId: string;
            distanceKm: components["schemas"]["DistanceKm"];
            near: components["schemas"]["Point"] | null;
            days: string[];
            perDay: boolean;
            timeWindowIds: components["schemas"]["TimeWindowId"][];
            hoursByDay: components["schemas"]["DayHours"][];
            /** @description How many games fit now, for "{n} matches". 0 for a cancelled request. */
            matchCount: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        MatchRequestsPage: {
            items: components["schemas"]["MatchRequest"][];
            nextCursor: string | null;
        };
        /**
         * @description Why this game came up, as facts about the game next to the request. The website does not show them yet;
         *     they are here so a later screen can ("Tomorrow evening, 2.4 km away").
         */
        MatchFacts: {
            /**
             * Format: date
             * @description The game's day in Europe/Bucharest, one of the request's `days`.
             */
            day: string;
            /** @description The game's start hour in Europe/Bucharest. */
            startHour: number;
            /** @description The request's window the start falls in; `null` with "Per day" on. */
            timeWindowId: components["schemas"]["TimeWindowId"] | null;
            /**
             * Format: double
             * @description From the request's `near` to the venue, rounded to 0.1 km. `null` when the player did not share a
             *     location or the game's place has no map location; the game then matched on the city.
             */
            distanceKm: number | null;
        };
        /**
         * @description A match card on the results screen. The span of the players' levels is `game.playersLevel`, the same as on
         *     the open games list.
         */
        Match: {
            game: components["schemas"]["OpenGame"];
            facts: components["schemas"]["MatchFacts"];
        };
        MatchesPage: {
            items: components["schemas"]["Match"][];
            nextCursor: string | null;
            requestStatus: components["schemas"]["MatchRequestStatus"];
        };
        /**
         * @description How a court is booked, from the seed: `online`, `phone`, or `mixed` (some sports online, others by phone;
         *     `bookingNote` says which).
         * @enum {string}
         */
        BookingMethod: "online" | "phone" | "mixed";
        /**
         * @description A venue with everything known about it. Some details are still missing for many venues; they are `null` or
         *     empty, and the venue sheet leaves them out. Every detail is Courtal's own (D5): none comes from Google.
         */
        VenueDetail: {
            id: string;
            /** @description The venue's city. For a venue in a commune of a metropolitan area, the city it belongs to. */
            cityId: string;
            /**
             * @description The town or commune the venue is in, with its county, for showing where a venue from another city is (the
             *     venue search across the country). `null` until the places are loaded (COURTAL-134).
             */
            place: components["schemas"]["Place"] | null;
            name: string;
            shortName: string;
            /** @description Empty while the team fills in the sports of a multi-sport base (D5). */
            sportIds: string[];
            bookingMethod: components["schemas"]["BookingMethod"];
            /** @description The booking line of the venue sheet in the user's language, for example "Online, card payment". */
            bookingNote: string;
            address: string | null;
            location: components["schemas"]["Point"] | null;
            /** @description Whose location this is, for the credit next to it. `null` when there is no location. */
            locationSource: components["schemas"]["LocationSource"] | null;
            /**
             * Format: double
             * @description With `sort=distance` and a location saved with the player's place, how far the venue is, rounded to 0.1 km.
             *     Otherwise `null`.
             */
            distanceKm: number | null;
            /** Format: uri */
            bookingUrl: string | null;
            /** @description The venue's own booking phone number, as people dial it. */
            phone: string | null;
            /** @description Photo addresses, the main one first. */
            photos: string[];
            /** @description How its courts are booked in Courtal (decision D35). `null` when they are not. */
            courtBooking: components["schemas"]["VenueCourtBooking"] | null;
        };
        /** @description A page of venues. */
        VenuesList: {
            items: components["schemas"]["VenueDetail"][];
            nextCursor: string | null;
            /**
             * @description How many venues match the filters (`cityId`, `sportId`, `q`) across every page, for "{n} venues in {city}".
             *     The same on every page.
             */
            total: number;
        };
        /**
         * @description `name`, or `distance` from the location saved with the player's place.
         * @default name
         * @enum {string}
         */
        VenueSort: "name" | "distance";
        /**
         * @description Where a venue's location comes from: `openstreetmap` (show "OpenStreetMap contributors" next to it, D25) or
         *     `venue`, the address on the venue's own pages or a location the venue confirmed.
         * @enum {string}
         */
        LocationSource: "openstreetmap" | "venue";
        VenuePin: {
            id: string;
            shortName: string;
            sportIds: string[];
            bookingMethod: components["schemas"]["BookingMethod"];
            location: components["schemas"]["Point"];
            locationSource: components["schemas"]["LocationSource"];
        };
        VenuePins: {
            items: components["schemas"]["VenuePin"][];
            /** @description `true` when the area holds more than 300 venues and only 300 are returned. */
            truncated: boolean;
        };
        /**
         * @description `municipality` (municipiu), `town` (oraș) or `commune` (comună).
         * @enum {string}
         */
        PlaceKind: "municipality" | "town" | "commune";
        /** @description A town or commune of Romania, from OpenStreetMap (decision D5). */
        Place: {
            /**
             * @description Treat it as opaque. The six cities of the old city picker keep their ids (`cluj`, `buc`, `bv`, `tm`, `iasi`,
             *     `bm`), so ids already saved keep working.
             */
            id: string;
            /** @description With diacritics, for example "Florești". */
            name: string;
            kind: components["schemas"]["PlaceKind"];
            /** @description The county's name, for example "Cluj". Bucharest's is "București". */
            county: string;
            /**
             * @description The city this place belongs to: the place itself, or the city of its metropolitan area (Florești belongs to
             *     `cluj`), or Bucharest for every place in Ilfov. Every city id is also a place id, so
             *     `GET /api/v1/places/{placeId}` with a `cityId` gives that city's name.
             */
            cityId: string;
            cityName: string;
            /** @description The middle of the place, to centre a map on. The same for everyone, so it says nothing about a player. */
            centre: components["schemas"]["Point"];
        };
        PlacesList: {
            items: components["schemas"]["Place"][];
        };
        /** @description Exactly one of `location` and `placeId`; anything else is a 400. */
        SetMyPlaceRequest: {
            location?: components["schemas"]["Point"];
            placeId?: string;
        };
        SportStats: {
            sportId: string;
            /** @description The level I set for the sport; `null` when I have not set one. */
            levelId: components["schemas"]["LevelId"] | null;
            gamesPlayed: number;
        };
        MyStats: {
            gamesPlayed: number;
            organised: number;
            /** @description "New players": people met through Courtal. */
            newPlayers: number;
            sports: components["schemas"]["SportStats"][];
        };
        Badge: {
            id: string;
            /** @description In the user's language. */
            title: string;
            /** @description An SVG path in a 24 x 24 box, from the seed. */
            iconPath: string;
            target: number;
            /** @description From 0 to `target`; "4 of 5". */
            progress: number;
            /**
             * Format: date-time
             * @description When it was earned; `null` while in progress.
             */
            earnedAt: string | null;
        };
        BadgesList: {
            items: components["schemas"]["Badge"][];
        };
        FeedPage: {
            items: components["schemas"]["FeedItem"][];
            nextCursor: string | null;
        };
        /**
         * @description One card of the feed. Only `achievement` for now; events and news come later (decision D10).
         *     For example "Mara earned Full squad", "Tennis doubles at Clujana", with "Cheer 12".
         */
        FeedItem: {
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            kind: "achievement";
            /**
             * Format: date-time
             * @description When the badge was earned.
             */
            at: string;
            /** @description The sport of the game that earned it; `null` when it is not known. */
            sportId: string | null;
            person: components["schemas"]["FeedPerson"];
            badge: components["schemas"]["FeedBadge"];
            /** @description In my language, for example "Mara earned Full squad", or "You earned Full squad" for mine. */
            title: string;
            /** @description The game that earned it, in my language, for example "Tennis doubles at Clujana". */
            subtitle: string | null;
            cheers: number;
            cheeredByMe: boolean;
        };
        /** @description Who earned it. First name only. */
        FeedPerson: {
            /** Format: uuid */
            userId: string;
            firstName: string;
            initial: string;
            isMe: boolean;
        };
        FeedBadge: {
            id: string;
            /** @description In my language. */
            title: string;
            /** @description An SVG path in a 24 x 24 box, from the seed. */
            iconPath: string;
        };
        /**
         * @description A row of History, for example "4 players, 2 new to you", or for a game I organised "Organised by you, 3 new
         *     to you" with "Full, 12 of 12 players" when every spot was taken.
         */
        HistoryGame: {
            /** Format: uuid */
            gameId: string;
            /** @description In the user's language. */
            title: string;
            sportId: string;
            /** Format: date-time */
            startsAt: string;
            venue: components["schemas"]["Venue"];
            /** @description Everyone who played, the organiser and friends added by name included. */
            players: number;
            /** @description The format's spots; the game was full when `players` equals `total`. */
            total: number;
            newToYou: number;
            organisedByMe: boolean;
        };
        HistoryPage: {
            items: components["schemas"]["HistoryGame"][];
            nextCursor: string | null;
        };
        /**
         * @description "Where" on the bug report sheet: Home, Find a match, Organise, Games, Chat, Courts, Profile or Something else.
         * @enum {string}
         */
        BugArea: "home" | "find" | "organise" | "games" | "chat" | "courts" | "profile" | "other";
        /**
         * @description "How much does it get in the way?": Small thing, Annoying or Blocks me.
         * @enum {string}
         */
        BugSeverity: "small" | "annoying" | "blocks";
        /**
         * @description - `harassment`: insults, threats or harassment;
         *     - `offensive`: hateful, sexual or otherwise offensive content;
         *     - `spam`: spam, scams or advertising;
         *     - `other`: anything else; say what in `text`.
         * @enum {string}
         */
        ReportReason: "harassment" | "offensive" | "spam" | "other";
        /** @description Exactly one of `userId`, `messageId` and `gameId`. */
        ReportInput: {
            /**
             * Format: uuid
             * @description The player reported.
             */
            userId?: string;
            /**
             * Format: uuid
             * @description The chat message reported. Its sender is the player reported.
             */
            messageId?: string;
            /**
             * Format: uuid
             * @description The game whose notes are reported. Its organiser is the player reported.
             */
            gameId?: string;
            reason: components["schemas"]["ReportReason"];
            /** @description Optional, what happened in the reporter's words. */
            text?: string;
        };
        ReportReceipt: {
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            createdAt: string;
        };
        /** @description A player I blocked, by first name and initial only. */
        BlockedPlayer: {
            /** Format: uuid */
            userId: string;
            firstName: string;
            initial: string;
            /** Format: date-time */
            blockedAt: string;
        };
        BlockedPlayersPage: {
            items: components["schemas"]["BlockedPlayer"][];
            nextCursor: string | null;
        };
        SuspendInput: {
            /** @description Why, for the team's own record. Never shown to the person. */
            note: string;
        };
        Suspension: {
            /** Format: uuid */
            userId: string;
            /** Format: date-time */
            suspendedAt: string;
            /** @description How many of the person's games were cancelled. */
            gamesCancelled: number;
        };
        BugReportForm: {
            area: components["schemas"]["BugArea"];
            /** @description "What happened?" Trimmed; only spaces is a 400. */
            text: string;
            severity: components["schemas"]["BugSeverity"];
            /** @description The screen or sheet that was open, for example `#find` or `game-sheet`. */
            screen?: string;
            /** @description The phone or computer model, when known. */
            device?: string;
            /** @description The operating system and version, for example "iOS 18.2". */
            os?: string;
            /** @description The browser and version, for example "Safari 18.2"; empty in the apps. */
            browser?: string;
            /** @description The website's build or the app's version. */
            appVersion?: string;
            /**
             * Format: binary
             * @description PNG, JPEG or WebP, at most 5 MB. Leave it out when "Add a screenshot" is off.
             */
            screenshot?: string;
        };
        BugReportReceipt: {
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            createdAt: string;
        };
        /** @description A report as the team sees it. The reporter appears by first name only. */
        BugReport: {
            /** Format: uuid */
            id: string;
            area: components["schemas"]["BugArea"];
            text: string;
            severity: components["schemas"]["BugSeverity"];
            screen: string | null;
            device: string | null;
            os: string | null;
            browser: string | null;
            appVersion: string | null;
            /** @description When true, `GET /api/v1/bug-reports/{reportId}/screenshot` returns it. */
            hasScreenshot: boolean;
            /** @description `null` once the person deleted their account. */
            reporter: components["schemas"]["ChatPerson"] | null;
            /** Format: date-time */
            createdAt: string;
        };
        BugReportsPage: {
            items: components["schemas"]["BugReport"][];
            nextCursor: string | null;
        };
        /**
         * @description How players pay the organiser. Courtal never moves the money (decision D9).
         * @enum {string}
         */
        PaymentMethod: "revolut" | "transfer" | "cash";
        CostSplitInput: {
            /** @description The court price in whole RON. */
            priceRon: number;
            method: components["schemas"]["PaymentMethod"];
            /**
             * @description The organiser's Revolut link (with `revolut`) or IBAN (with `transfer`), shown only to players inside their
             *     own request. `null` for cash, or when the organiser shares it another way.
             */
            paymentDetails: string | null;
        };
        SetPaidRequest: {
            paid: boolean;
        };
        SetInSplitRequest: {
            /** @description `true` to include the late leaver in the split, `false` to leave them out. */
            inSplit: boolean;
        };
        CostSplitPlayer: {
            /** Format: uuid */
            membershipId: string;
            /**
             * Format: uuid
             * @description `null` for a friend added by name, who gets no requests.
             */
            userId: string | null;
            firstName: string;
            paid: boolean;
            /** @description A request was sent to this player. */
            requested: boolean;
            /**
             * @description `true` for a player who left after the late time, shown with "Left late", whatever `attendance` says
             *     now. `false` for everyone with a spot.
             */
            lateLeaver: boolean;
            /**
             * @description Whether the player counts in the split and gets the request and the reminders. Always `true` with a spot.
             *     For a late leaver it is the organiser's choice (`setLateLeaverInSplit`), `false` until they make it.
             */
            inSplit: boolean;
            /**
             * @description `true` for someone who is no longer in the game: a late leaver, or one who had paid before they went. The
             *     second is listed until the organiser marks them Not paid, once the money is given back.
             */
            left?: boolean;
            /** @description What the player paid: the share when they were marked Paid. `null` while not paid, or when it is not known. */
            paidRon?: number | null;
            /**
             * @description What was paid less the share now, which changes when players come and go: above 0 is to give back, below 0
             *     is still to pay. What someone out of the split paid is all to give back.
             */
            differenceRon?: number | null;
            /**
             * @description Whether the player came (F5), from the game's start; `null` before it. The organiser only sees
             *     this list.
             */
            attendance: components["schemas"]["Attendance"] | null;
        };
        CostSplit: {
            priceRon: number | null;
            method: components["schemas"]["PaymentMethod"] | null;
            paymentDetails: string | null;
            /**
             * @description How many people the price is divided by; "Each of {n} players pays". Everyone in the game, the organiser
             *     included, plus the late leavers with `inSplit: true`.
             */
            filledSpots: number;
            /** @description The price divided by `filledSpots`, rounded up to the whole RON. */
            shareRon: number | null;
            /**
             * Format: date-time
             * @description When requests were sent; while `null` the button is "Send payment requests", then "Send a reminder".
             */
            requestsSentAt: string | null;
            /**
             * @description Everyone in the game except the organiser, in roster order. From the game's start, players who cancelled
             *     late are listed too, after the others, with `lateLeaver: true` and `attendance: late_cancel`. By default
             *     they are out of the split (D29 Q6, `inSplit: false`): they are not counted in `filledSpots`, and get no
             *     new request or reminder. They keep their Paid toggle and `requested`, so a request sent before they left
             *     can still be marked Paid. The organiser may include them with `setLateLeaverInSplit`.
             */
            players: components["schemas"]["CostSplitPlayer"][];
        };
        /** @description `amountRon` is my share now, or what I was asked for when I am out of the split. */
        MyPayment: {
            /** Format: uuid */
            gameId: string;
            /** @description In the user's language. */
            title: string;
            organiserFirstName: string;
            amountRon: number;
            method: components["schemas"]["PaymentMethod"];
            paymentDetails: string | null;
            paid: boolean;
            /** @description What I paid: the share when they were marked Paid. `null` while not paid, or when it is not known. */
            paidRon?: number | null;
            /**
             * @description What was paid less the share now, which changes when players come and go: above 0 is to give back, below 0
             *     is still to pay. What I paid while out of the split is all to give back.
             */
            differenceRon?: number | null;
            /** Format: date-time */
            requestedAt: string;
        };
        /**
         * @description Who gets which (from `kit/docs/03-data-model.md`):
         *     - `join_request`: the organiser, when someone asks to join.
         *     - `request_accepted`, `request_declined`: the person who asked.
         *     - `game_changed`, `game_cancelled`: everyone in the game or waiting to be, except the organiser. A new time or
         *       place is emailed every time, two minutes after the first of several changes in a row. Opening the game or its
         *       invite link marks `game_changed` as read.
         *     - `chat_message`: the chat's members (group chat, E5).
         *     - `match_found`: the person whose match request it fits (E6).
         *     - `payment_request`, `payment_reminder`: the player asked to pay (E10).
         *     - `next_occurrence`: the players of a repeating game (E10). Not for a series linked to a group, whose members
         *       get `sign_up_open` instead.
         *     - `player_left`: the organiser, when a player leaves their game. The text names the player and the position
         *       that opened, for example "Vlad left Football 6v6. A defender spot is open." A player removed by the
         *       organiser does not cause one. Bursts are grouped like chat messages.
         *     - `player_joined`: the organiser, when someone takes a spot straight from the invite link (`linkJoin: instant`,
         *       decision D2). Accepting a request does not cause one. Bursts are grouped like chat messages.
         *     - `removed_from_game`: the player the organiser removed. `gameId` is `null`, since the game is no longer theirs
         *       to open. Also the members of a group that was deleted.
         *     - `added_to_game`: someone the organiser put into a new or edited game, from the people they played with. They can
         *       leave it like any other game.
         *     - `game_reminder`: every accepted player and the organiser, before a game with a day and time that is not
         *       cancelled: the evening before and 2 hours before it (decision D29, Q5). A reminder whose time had already
         *       passed when the person got their spot, or when the game was moved, is skipped.
         *     - `confirm_reminder`: players of a repeating game still `to_confirm` (decision D8), once, the evening before
         *       the game, asking them to confirm or leave; they get it instead of `game_reminder`. The organiser gets one
         *       too, saying how many have not confirmed, when any have not.
         *     - `group_join_request`: a group's organiser, when someone asks to join through the group's link.
         *     - `group_invitation`: the person the organiser added from "people you played with", to accept or decline.
         *     - `group_request_accepted`: the person whose request to join a group the organiser accepted.
         *     - `sign_up_open`: the members of a group, when sign-up for one of its games opens.
         *     - `sign_up_result`: every member who signed up, when the list is decided at `closesAt` ("You're in" or
         *       "You're a reserve, number 2").
         *     - `spot_offer`: everyone in the current wave of a replacement, when a free spot is offered to them.
         *     - `spot_filled`: the others who were offered the spot, when someone took it; and the organiser, when the spot
         *       is filled or when every wave passed without a taker.
         *     - `not_enough_players`: the organiser of a group's game, at `closesAt`, when fewer players have a spot than
         *       the group's `minPlayers`. Sent once. They play anyway (`playAnyway`) or cancel the game (`cancelGame`);
         *       the players are told as for any cancelled game. Until they answer, the game sheet has
         *       `signUp.belowMinimum: waiting`.
         *     - `sign_up_reminder`: the members of a group who have not answered (not signed up and not said "Not this
         *       week"), once, 3 hours before sign-up for a game closes (decision D29, Q5). Skipped when sign-up opens later
         *       than that.
         *     - `court_booking_moved`, `court_booking_cancelled`: the player who booked a court in the app, when the venue
         *       moved or cancelled it (decision D35). Bookings made on WhatsApp are told there instead.
         *     - `court_booking_reminder`: whoever booked a court, 24 hours and 3 hours before (decision D35), unless WhatsApp
         *       reminds them. One that would go out between 22:00 and 08:00 goes at 20:00 the evening before. A game with a
         *       booked court follows these times for its `game_reminder` too, and the one who booked gets only this one.
         *     - `court_booking_made`: a player who booked a court in the app, or moved it there, a minute later, with the
         *       price and until when it can be changed. It is never unread, and goes away when the booking is moved or cancelled.
         *     - `court_free`: a player who asked for a taken time (`askForCourt`), once, when it can be booked again.
         *
         *     Where they open:
         *     - `group_join_request`, `group_invitation`, `group_request_accepted` carry `groupId` and open the group sheet
         *       (`getGroup`); their push `url` is `https://courtal.app/groups/{groupId}`. For `group_invitation`, the sheet
         *       has `myRole: invited`, and the person answers with `acceptGroupInvitation` or `declineGroupInvitation` by
         *       `groupId` (the group's link code is the organiser's only).
         *     - `sign_up_open`, `sign_up_result`, `spot_offer`, `spot_filled`, `not_enough_players`, `sign_up_reminder` carry
         *       `gameId` and open the game sheet (`getGameDetail`); their push `url` is the game's link,
         *       `https://courtal.app/g/{code}`.
         *     - `court_booking_made`, `court_booking_moved`, `court_booking_cancelled`, `court_booking_reminder` carry `courtBookingId` and open that booking
         *       (`getMyCourtBooking`), or the game its court is for, in `gameId`; without a game their push `url` is `https://courtal.app/bookings/{courtBookingId}`.
         *     - `court_free` carries `courtSheet` and opens the venue's times at that hour; its push `url` is
         *       `https://courtal.app/courts?sheet=court:{courtSheet}`.
         * @enum {string}
         */
        NotificationType: "join_request" | "request_accepted" | "request_declined" | "game_changed" | "game_cancelled" | "chat_message" | "match_found" | "payment_request" | "payment_reminder" | "next_occurrence" | "player_left" | "player_joined" | "removed_from_game" | "added_to_game" | "game_reminder" | "confirm_reminder" | "group_join_request" | "group_invitation" | "group_request_accepted" | "sign_up_open" | "sign_up_result" | "spot_offer" | "spot_filled" | "not_enough_players" | "sign_up_reminder" | "court_booking_moved" | "court_booking_cancelled" | "court_booking_reminder" | "court_booking_made" | "court_free";
        Notification: {
            /** Format: uuid */
            id: string;
            type: components["schemas"]["NotificationType"];
            /** @description Short, ready to show, in the user's language. */
            text: string;
            /**
             * Format: uuid
             * @description The game to open on tap, if any.
             */
            gameId: string | null;
            /**
             * Format: uuid
             * @description The chat to open on tap, if any; it wins over `gameId`.
             */
            chatId: string | null;
            /**
             * Format: uuid
             * @description The group to open on tap, for the group types; `null` otherwise.
             */
            groupId: string | null;
            /**
             * Format: uuid
             * @description My court booking to open on tap, for the court booking types; `null` otherwise.
             */
            courtBookingId: string | null;
            /**
             * @description For `court_free`, the time to open: the venue, the sport, the length in minutes and the start in seconds
             *     since 1970, `enjoy:tennis:60:1798561800`.
             */
            courtSheet?: string | null;
            /** @description How many events this notification groups. */
            count: number;
            read: boolean;
            /** Format: date-time */
            createdAt: string;
            /**
             * Format: date-time
             * @description The latest event it groups. The list is sorted by this.
             */
            updatedAt: string;
        };
        NotificationsPage: {
            items: components["schemas"]["Notification"][];
            nextCursor: string | null;
            unreadCount: number;
        };
        MarkNotificationsReadRequest: {
            /** @description Leave out, or send an empty list, to mark everything read. */
            ids?: string[];
        };
        NotificationSetting: {
            type: components["schemas"]["NotificationType"];
            /** @description Sent only once my email is confirmed (`Me.emailConfirmedAt`). */
            email: boolean;
            push: boolean;
        };
        NotificationSettings: {
            /** @description Every notification type, in the order of `NotificationType`. */
            items: components["schemas"]["NotificationSetting"][];
            /** @description The VAPID public key, base64url. `null` when this server does not send push. */
            pushPublicKey: string | null;
        };
        NotificationSettingsUpdate: {
            items: components["schemas"]["NotificationSetting"][];
        };
        PushSubscriptionInput: {
            /** @description The push service's HTTPS address for this browser. */
            endpoint: string;
            keys: components["schemas"]["PushSubscriptionKeys"];
        };
        PushSubscriptionKeys: {
            /** @description The browser's public key, base64url. */
            p256dh: string;
            /** @description The browser's auth secret, base64url. */
            auth: string;
        };
        /**
         * @description Not an endpoint: the JSON inside every web push, for the service worker. Show `text` with `tag` as the
         *     notification's tag, so an update of a grouped notification replaces the earlier one. On click, open `url`.
         */
        PushMessage: {
            /** Format: uuid */
            notificationId: string;
            type: components["schemas"]["NotificationType"];
            /** @description The same text as in the in-app list, in the user's language. */
            text: string;
            count: number;
            /** Format: uuid */
            gameId: string | null;
            /** Format: uuid */
            chatId: string | null;
            /**
             * Format: uuid
             * @description The group, for the group types; `null` otherwise.
             */
            groupId: string | null;
            /**
             * Format: uuid
             * @description The court booking, for the court booking types; `null` otherwise.
             */
            courtBookingId: string | null;
            /** @description As in `Notification`. */
            courtSheet?: string | null;
            /**
             * @description Where to go on click: the game's link (`https://courtal.app/g/{code}`) when there is a game, the group
             *     sheet (`https://courtal.app/groups/{groupId}`) for the group types, the booking
             *     (`https://courtal.app/bookings/{courtBookingId}`) for the court booking types, otherwise the website.
             */
            url: string;
            /** @description The same for every update of one notification. */
            tag: string;
        };
        /**
         * @description `active` creates the next games, `paused` waits, `ended` is over for good.
         * @enum {string}
         */
        SeriesStatus: "active" | "paused" | "ended";
        /**
         * @description A repeating game (E10, D8). Each of its games is a game of its own, with its own chat and link.
         *
         *     A series linked to a group (`groupId`) creates each next game for the group, and uses sign-up instead of D8's
         *     roster carry-over: nobody is carried over or `to_confirm`, the members sign up for each game with the group's
         *     settings, and sign-up never opens before the game exists (D29 Q25). A series without a group keeps D8. The
         *     series is linked through its games' `GameInput.groupId`; deleting the group ends the series.
         */
        Series: {
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            repeat: "weekly" | "biweekly";
            status: components["schemas"]["SeriesStatus"];
            /** @description The day of the week its games are on, as in the reference data (`mon` to `sun`). */
            weekday: string;
            /** @description Local time in Cluj; it stays the same when the clocks change. */
            startTime: string;
            /**
             * Format: date
             * @description The last day a game may be on, or `null` for no end.
             */
            endsOn: string | null;
            /**
             * Format: date
             * @description The day of the next game not created yet; `null` when the series is ended.
             */
            nextDay: string | null;
            /**
             * Format: uuid
             * @description The newest game of the series.
             */
            latestGameId: string | null;
            /**
             * Format: uuid
             * @description The group the series creates its games for; `null` when it has none.
             */
            groupId: string | null;
        };
        SeriesUpdate: {
            /** @enum {string} */
            status: "active" | "paused" | "ended";
            /** Format: date */
            endsOn: string | null;
        };
        LevelSurvey: {
            sportId: string;
            /**
             * @description The survey's version for this sport: 1 for the first survey (COURTAL-125), 2 once the sport is rewritten
             *     in the new shape (COURTAL-182 to COURTAL-186). Compare with `PlayerLevel.surveyVersion`.
             */
            version: number;
            questions: components["schemas"]["LevelSurveyQuestion"][];
        };
        LevelSurveyQuestion: {
            id: string;
            text: string;
            /** @description False for a context question, which is stored but never changes the level. */
            scored: boolean;
            /** @description A line to show above the question, for example the line on the first skill question. */
            note: string | null;
            /** @description For a follow-up, which earlier answers show it. `null` when it is always shown. */
            showIf: components["schemas"]["LevelSurveyShowIf"] | null;
            answers: components["schemas"]["LevelSurveyAnswer"][];
        };
        LevelSurveyShowIf: {
            /** @description An earlier question of the same survey. */
            questionId: string;
            /** @description The question is shown when one of these answers was chosen. */
            answerIds: string[];
        };
        LevelSurveyAnswer: {
            id: string;
            text: string;
            /** @description A second line, saying what the answer looks like in a game. */
            description: string | null;
            /** @description A position id from the reference data. Choosing this answer sets my preferred position. */
            positionId: string | null;
        };
        LevelSurveyAnswers: {
            /**
             * @description The `LevelSurvey.version` these answers are for. The website always sends it. Left out, the answers are
             *     taken as for the current version, so a website from before COURTAL-181 keeps working while both deploy.
             */
            version?: number;
            answers: components["schemas"]["LevelSurveyChoice"][];
        };
        LevelSurveyChoice: {
            questionId: string;
            answerId: string;
        };
        LevelAdjustment: {
            /** @description Steps of 0.1. */
            adjustment: number;
        };
        LevelBand: {
            /** @description Where the band starts on the 0 to 7 scale. */
            from: number;
            /** @description In the signed-in user's language, for example "Intermediate". */
            name: string;
            description: string;
        };
        /** @description A player's level for one sport (D24). */
        PlayerLevel: {
            sportId: string;
            /** @description The level to use, 0 to 7 in steps of 0.1. The survey's level plus the adjustment. */
            level: number;
            /** @description What the survey gave. */
            surveyLevel: number;
            /** @description What the player moved it by, -0.5 to 0.5. */
            adjustment: number;
            band: components["schemas"]["LevelBand"];
            /** Format: date-time */
            surveyedAt: string;
            /** @description The version of the survey this level came from. Results from before COURTAL-180 are 1. */
            surveyVersion: number;
            /**
             * @description The sport's survey version now (`LevelSurvey.version`). When it is higher than `surveyVersion`, the
             *     level came from an older survey and the sport's level row offers the new one.
             */
            currentSurveyVersion: number;
        };
        MapLoadAllowance: {
            /** @description Map loads allowed per person per day. */
            limit: number;
            /** @description Loads left today after this one. */
            remaining: number;
            /**
             * Format: date-time
             * @description When the count starts again, at the next midnight in Europe/Bucharest.
             */
            resetsAt: string;
        };
        /** @enum {string} */
        MemberAction: "accept" | "decline" | "remove";
        /**
         * @description My place in a game.
         *     - `organiser`: I organise it.
         *     - `accepted`: I play.
         *     - `requested`: I asked and wait for the organiser.
         *     - `to_confirm`: a game of a series kept my spot from last time, and I have not confirmed this week yet (D8). It
         *       counts as a filled spot. Never used for a series linked to a group (D29 Q25).
         *     - `signed_up`: a game of my group; I signed up and wait for the list to be decided at `closesAt`.
         *     - `reserve`: I wait for a free spot, at the place in `myReservePlace`: among the reserves of my group's game, or
         *       on the waiting list of a full game outside a group (`waitForSpot`), where a free spot is offered to everyone
         *       waiting for it at once. In a group I get the next
         *       free spot offered first, in that order. It does not count as a filled spot.
         *     - `declined_week`: a game of my group; I said "Not this week", or I left it after signing up, from a place
         *       among the reserves or from a spot. I am not asked to sign up again, and I can still sign up until the game
         *       starts.
         * @enum {string}
         */
        MyGameStatus: "organiser" | "accepted" | "requested" | "to_confirm" | "signed_up" | "reserve" | "declined_week";
        PublicPosition: {
            /** @description `null` when positions are off: every spot is public. */
            positionId: string | null;
            open: number;
        };
        /** @description A card in "Open games near you", on the Games tab and in Find a match results (`Match.game`). */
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
            /** @description My place among the reserves when `myStatus` is `reserve`, from 1; otherwise `null`. */
            myReservePlace: number | null;
            /**
             * @description The lowest and highest level of the players holding a spot, in the game's sport, the organiser
             *     included. No names and no count. Players without a level and guests are left out; `null` when nobody in
             *     the game has a level.
             */
            playersLevel: components["schemas"]["PlayersLevel"] | null;
        };
        /**
         * @description The span of levels of the players in a game (D24), on the 0 to 7 scale in steps of 0.1. It reveals nothing
         *     new: it is computed only from the same `level` numbers that the game sheet (`getGameDetail`,
         *     `PlayerSummary.level`) already shows to anyone signed in for a game open to everyone, and open games and
         *     matches are always open to everyone. D24 leaves open what else other players see of a level, so nothing
         *     else is used.
         */
        PlayersLevel: {
            min: number;
            /** @description Equal to `min` when only one player has a level. */
            max: number;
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
            avatarUrl: components["schemas"]["AvatarUrl"];
            /**
             * @description The player's level in the game's sport (D24). `null` when they have none, which the sheet shows as
             *     "Unleveled" (D7), and for a guest.
             */
            level: number | null;
            /** @description Their own assessment from before the survey. `null` when not set (D3) or for a guest. */
            levelId: components["schemas"]["LevelId"] | null;
            gamesPlayed: number;
            positionId: string | null;
            organiser: boolean;
            guest: boolean;
            /**
             * @description Organiser view of `GameDetail.players` only. `true` for a player who left after the game's late time
             *     (`lateCancelHours`, or the group's `lateAfter`), whose attendance is `late_cancel`; `false` for everyone
             *     holding a spot. `null` everywhere else: for other viewers, in `GameDetail.organiser` and in
             *     `JoinRequest.player`. Other players never see who left late; a player sees their own in
             *     `GameDetail.myLeftLate`.
             */
            leftLate: boolean | null;
            /**
             * @description `JoinRequest.player` only, for the organiser: the position the person prefers in the game's sport, from
             *     their sports (`MySport.preferredPositionId`). `null` when they chose none, and everywhere else.
             */
            preferredPositionId: string | null;
        };
        /**
         * @description Someone waiting for the organiser's answer. `player.preferredPositionId` says where they like to play in the
         *     game's sport, which may differ from the `positionId` they asked for.
         */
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
            /** @description A game without a time only, for someone who came with the link (COURTAL-382). When they can play. */
            availableTimes?: components["schemas"]["AvailableTime"][];
        };
        AvailableTime: {
            /** Format: date */
            day: string;
            timeWindowId: components["schemas"]["TimeWindowId"];
        };
        /** @description A day and time of day that players of a game without a time picked. */
        PlayersTime: {
            /** Format: date */
            day: string;
            timeWindowId: components["schemas"]["TimeWindowId"];
            /** @description The accepted players who can play then. Never empty. */
            firstNames: string[];
        };
        /**
         * @description The game sheet. `requests` and `openToEveryone` are only filled for the organiser, and only the organiser sees
         *     who left late (`players[].leftLate`).
         */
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
            /**
             * @description Accepted players, organiser included. In the organiser's view, players who left after the late time are
             *     listed too, after the others, with `leftLate: true`. They hold no spot: they are not counted as filled
             *     spots, and stay listed so the organiser knows and can change their attendance (`setAttendance`). Other
             *     viewers never see them.
             */
            players: components["schemas"]["PlayerSummary"][];
            myStatus: components["schemas"]["MyGameStatus"] | null;
            /**
             * @description A game outside a group: leaving less than this many hours before the start counts as late, so the sheet
             *     can say "Cancelling now counts as late". `null` when there is no late time, and for a group's game, whose
             *     late time is `signUp.lateAfter`.
             */
            lateCancelHours: components["schemas"]["LateCancelHours"] | null;
            /**
             * @description `true` when I left this game after its late time, so my attendance is `late_cancel`. Only my own; `false`
             *     otherwise.
             */
            myLeftLate: boolean;
            /**
             * @description Organiser view only, outside groups: the first names of those waiting for a free spot, in order. Missing for
             *     anyone else, and in a group's game, whose reserves are in `listSignUps`.
             */
            waiting?: string[];
            /**
             * @description `true` when the organiser declined my request or took me out of the game: asking again from the public list
             *     answers `request-declined`. With the invite link I can still ask, also when others join with it straight
             *     away. Only my own; `false` or missing otherwise.
             */
            turnedDown?: boolean;
            /** @description Organiser view only, for the "Private" or "Open to everyone" label. */
            openToEveryone?: boolean | null;
            /** @description Organiser view only. */
            requests?: components["schemas"]["JoinRequest"][] | null;
            /**
             * Format: uuid
             * @description The group the game belongs to; `null` when it is not a group's game.
             */
            groupId: string | null;
            /** @description My place among the reserves when `myStatus` is `reserve`, from 1; otherwise `null`. */
            myReservePlace: number | null;
            /**
             * @description A group's game only: its sign-up times and my own place and reason. `null` for other games, and for
             *     someone outside the group who has no spot in it: they ask to join.
             *     Never anyone else's reason.
             */
            signUp: components["schemas"]["GameSignUp"] | null;
            /** @description Free spots of this game offered to me now (F4). `[]` when there are none. */
            mySpotOffers: components["schemas"]["SpotOffer"][];
            /**
             * @description Whether I came, as the organiser marked it, from the game's start. Only my own; `null` before
             *     the start.
             */
            myAttendance: components["schemas"]["Attendance"] | null;
            /**
             * @description Notes for players, as the organiser wrote them, for everyone who sees this sheet. Show it as plain text
             *     with its line breaks, never as links. `null` when there are none. Anyone but the organiser can report it
             *     (`sendReport` with `gameId`).
             */
            notes: string | null;
            /** @description The court booked for it; left out when none is. */
            courtBooking?: components["schemas"]["GameCourt"];
            /**
             * @description The court booked for it was cancelled, by the organiser or by the venue, and the organiser has not changed
             *     the game since.
             */
            courtCancelled?: boolean;
            /**
             * @description A game without a time (`court: find_later`): when its accepted players can play, the time that suits most
             *     first (COURTAL-382). For the organiser and the accepted players; empty for anyone else and other games.
             *     The organiser and friends added by name do not pick.
             */
            playersTimes?: components["schemas"]["PlayersTime"][];
            /**
             * Format: int32
             * @description How many accepted players picked at least one time that is still offered.
             */
            playersWithTimes?: number;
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
            /** @description `null` for a game of my group whose sign-up is open and that I have not answered yet. */
            myStatus: components["schemas"]["MyGameStatus"] | null;
            organiserFirstName: string;
            filled: number;
            total: number;
            /** @description For games I organise; 0 otherwise. */
            waitingRequests: number;
            /** @description My place among the reserves when `myStatus` is `reserve`, from 1; otherwise `null`. */
            myReservePlace: number | null;
            /**
             * Format: date-time
             * @description A game of my group whose sign-up is open and that I have not answered: when sign-up closes ("Sign up by
             *     Saturday 20:00"). Otherwise `null`.
             */
            signUpClosesAt: string | null;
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
            avatarUrl: components["schemas"]["AvatarUrl"];
            sportId: string;
            /** @description The player's level for this sport from the survey (D24), 0 to 7, or `null`. */
            level?: number | null;
            levelId: components["schemas"]["LevelId"] | null;
            /** @description Finished games in this sport. */
            gamesPlayed: number;
            preferredPositionId: string | null;
            /** @description Whether I blocked this player, to show "Block" or "Unblock" on the sheet. Whether they blocked me is never shown. */
            blockedByMe: boolean;
        };
        /**
         * @description `have`: "I have a court", with a day and start time. `find_later`: "Find one later", with candidate days and time windows.
         * @enum {string}
         */
        CourtStatus: "have" | "find_later";
        /**
         * @description `weekly` or `biweekly` (every two weeks) makes the game the first of a series (E10, D8): the next game is
         *     created 3 days before its day, on the same weekday and local time, with last time's players to confirm.
         *     Only games with a set day and time (`court: have`) can repeat. For a game with a `groupId`, each next game
         *     is created for the group, whose members sign up instead (D29 Q25).
         * @enum {string}
         */
        Repeat: "once" | "weekly" | "biweekly";
        /**
         * @description For a game outside a group: how many hours before the start leaving counts as a late cancellation. A player
         *     with a spot who leaves after that gets `attendance: late_cancel`, which only the organiser and the player
         *     see (D29 Q7). A group's game uses the group's `lateAfter` instead.
         * @enum {integer}
         */
        LateCancelHours: 2 | 6 | 12 | 24 | 48;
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
            /**
             * @description A friend without an account. The organiser sees it as typed; everyone else only its first word, with an
             *     initial or a number after it ("Andrei P.").
             */
            name?: string;
            /**
             * Format: uuid
             * @description Someone from "people you played with"; anyone else gets a 400. They are told, with `added_to_game`.
             */
            userId?: string;
        };
        /** @description The Organise form. Creating and editing a game send the same fields. */
        GameInput: {
            /**
             * @description Only for an edit: the `Game.revision` the form was filled in from. Left out, the edit is saved whatever
             *     changed meanwhile.
             */
            basedOn?: string | null;
            /**
             * Format: uuid
             * @description Only for a new game: a new key for each game the organiser makes, and the same one when repeating a
             *     request that got no answer. A key already used gives back the game made with it.
             */
            requestKey?: string | null;
            sportId: string;
            /** @description A format of the sport, for example `6v6`. */
            formatId: string;
            /** @description "Play with positions". Only for formats with named positions. */
            positionsEnabled: boolean;
            levelId: components["schemas"]["LevelId"];
            cityId: string;
            /**
             * @description A venue from the reference data that hosts the sport. Either this or `customVenueName`; neither for
             *     `find_later` without a court yet.
             */
            venueId?: string | null;
            /**
             * @description A place the organiser typed. Either this or `venueId`; neither for `find_later` without a
             *     court yet. A phone number, an email address or a link in it gets a 400.
             */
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
            /**
             * Format: uuid
             * @description "For a group": one of my groups, of the same sport. Its members get sign-up for the game, with the group's
             *     settings, and with `repeat` each next game is created for the group. Only with `court: have` (D22), and
             *     the group's `lateAfter` must come before the start. `null` or left out: not a group's game.
             *
             *     In a group's game, members always come in through sign-up. `linkJoin` and `openToEveryone` keep their
             *     meaning for people who are not members: they join from the game's link or ask from the open list as for
             *     any game, and only take a spot that is free when they come in (reason `joined_from_link` on the list).
             *     A member who uses the game's link or the open list gets 409 `already-member` and signs up instead. To
             *     invite people to the group itself, share the group's link (`Group.inviteLink`).
             */
            groupId?: string | null;
            /**
             * @description "Cancelling late": leaving less than this many hours before the start counts as late. Only for a game
             *     outside a group with `court: have`; with a `groupId` or with `court: find_later` it must be `null` or left
             *     out (a validation error on `lateCancelHours` otherwise), and a group's game uses the group's `lateAfter`.
             *     `null` or left out: no late time. Editing a game replaces it like the other fields.
             */
            lateCancelHours?: components["schemas"]["LateCancelHours"] | null;
            /**
             * @description "Notes for players": the organiser's own words, for example the rules of the game or which shirt to bring.
             *     At most 200 characters (decision D29, Q8). Trimmed; line breaks are kept. `null`, left out or empty: no
             *     notes. Editing a game replaces it like the other fields, and in a series the next games copy it.
             *
             *     A phone number, an email address or a link in the text is refused with a validation error on `notes`.
             */
            notes?: string | null;
            /**
             * @description The game's court in the venue's calendar (decision D35), only with `court: have` at a venue with
             *     `courtBooking`. Left out or `null`: no court is booked, and one already booked stays as it is.
             */
            courtBooking?: components["schemas"]["GameCourtInput"] | null;
        };
        /**
         * @description What happens to the game's court, in one step with the game: when it is refused, the game is not made or changed
         *     either. The court is for this game only, not for the next ones of its series.
         */
        GameCourtInput: {
            /**
             * @description - `book`: books a court for the game's day, time and length, at `priceRon`, with a new `idempotencyKey`. The
             *       same key sent again with `createGame` gives the game already made.
             *     - `use`: `bookingId`, a coming booking of mine at the same venue, for the same sport, start and length.
             *
             *     Only when editing a game that has a court:
             *     - `move`: moves the booking to the game's new time, at `priceRon`.
             *     - `leave`: the game goes on without it, and the booking stays mine.
             *     - `cancel`: cancels the booking.
             * @enum {string}
             */
            action: "book" | "use" | "move" | "leave" | "cancel";
            /**
             * Format: int32
             * @description `book` and `move`: the price the player saw in `getCourtTimes`.
             */
            priceRon?: number | null;
            /**
             * Format: uuid
             * @description `book` only.
             */
            idempotencyKey?: string | null;
            /**
             * Format: uuid
             * @description `use` only.
             */
            bookingId?: string | null;
        };
        /**
         * @description The court booked for a game. When the venue moved it, its times differ from the game's until the organiser
         *     changes the game.
         */
        GameCourt: {
            /**
             * Format: uuid
             * @description For `getMyCourtBooking`, for the organiser only; `null` for everyone else.
             */
            bookingId: string | null;
            courtName: string;
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt: string;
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
            /**
             * @description `true` for someone who joined by themselves, with the invite link or by asking. An edit leaves their spot
             *     alone, so they are not sent in `namedPlayers`. `false` for the organiser and for friends the organiser
             *     added, with an account or by name.
             */
            joined?: boolean;
            /**
             * @description `false` while a player carried over from last time's game of a series has not confirmed this week (D8).
             *     Always `true` otherwise.
             */
            confirmed?: boolean;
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
            /** @description Empty for a "Find one later" game that has no court yet. */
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
            /** @description The series this game belongs to; left out when it is not in one. */
            series?: components["schemas"]["Series"];
            repeat: components["schemas"]["Repeat"];
            openToEveryone: boolean;
            publicPositionIds: string[];
            linkJoin: components["schemas"]["LinkJoin"];
            roster: components["schemas"]["RosterPosition"][];
            spotsOpen: number;
            /** Format: date-time */
            createdAt: string;
            /**
             * Format: uuid
             * @description The group the game belongs to; `null` when it is not a group's game.
             */
            groupId: string | null;
            /**
             * @description The late time the organiser chose (`GameInput.lateCancelHours`). `null` when there is none, and always for
             *     a group's game, which uses the group's `lateAfter`.
             */
            lateCancelHours: components["schemas"]["LateCancelHours"] | null;
            /** @description Notes for players (`GameInput.notes`). `null` when there are none. */
            notes: string | null;
            /** @description The court booked for it; left out when none is. */
            courtBooking?: components["schemas"]["GameCourt"];
            /**
             * @description Changes whenever something `GameInput` holds does; people joining do not change it. Send it as
             *     `GameInput.basedOn` with an edit.
             */
            revision?: string;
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
            /**
             * @description Whether somebody can wait for a spot when the game or a position is full (`waitFromInvite`): games outside a
             *     group that have a time.
             */
            waitingList?: boolean;
            /** @description My place on the waiting list of a full game (`waitFromInvite`); `null` or missing otherwise. */
            myWaitingPlace?: number | null;
            /** @description Whether a spot opened that I waited for and can take now, in the game (`takeSpotOffer`). */
            spotOffered?: boolean;
            code: string;
            status: components["schemas"]["GameStatus"];
            /** @description In the viewer's language (`Accept-Language`, D4). */
            title: string;
            sportId: string;
            formatId: string;
            organiserFirstName: string;
            /** @description Empty for a "Find one later" game that has no court yet. */
            venueName: string;
            levelId: components["schemas"]["LevelId"];
            court: components["schemas"]["CourtStatus"];
            /** Format: date-time */
            startsAt: string | null;
            lengthMinutes: number;
            candidateDays: string[];
            timeWindowIds: components["schemas"]["TimeWindowId"][];
            positionsEnabled: boolean;
            /** @description How the link lets people in now. `approval` for a group's game until its list is decided. */
            linkJoin: components["schemas"]["LinkJoin"];
            openPositions: components["schemas"]["OpenPosition"][];
            /** @description The people already in, by first name. */
            players: components["schemas"]["InvitePlayer"][];
            /** @description `null` when signed out or not in the game. */
            myStatus: components["schemas"]["MyInviteStatus"] | null;
            /**
             * Format: uuid
             * @description The game, to open it in the app. `null` when `myStatus` is `null` and `groupMember` is `false`.
             */
            gameId: string | null;
            /**
             * @description `true` for a member of the game's group, whatever `myStatus` is: show the way to the game, where they sign
             *     up, instead of the spots.
             */
            groupMember?: boolean;
            /**
             * @description Notes for players, as the organiser wrote them. Show it as plain text with its line breaks, never as
             *     links. `null` when there are none.
             */
            notes: string | null;
        };
        JoinInviteRequest: {
            /** @description The spot's position. `null` when positions are off or for "Find one later" games. */
            positionId?: string | null;
            /** @description "Find one later" games: when the person can play, each day with its time of day. */
            availableTimes?: components["schemas"]["AvailableTime"][];
            /**
             * @deprecated
             * @description Use `availableTimes`. Without it, every one of these days at every one of the times of day.
             */
            availableDays?: string[];
            /** @deprecated */
            availableTimeWindowIds?: components["schemas"]["TimeWindowId"][];
        };
        /** @enum {string} */
        JoinStatus: "accepted" | "requested";
        WaitingPlace: {
            /** Format: uuid */
            gameId: string;
            positionId: string | null;
            /** @description My place among those waiting for this position, or for the game when positions are off. */
            place: number;
        };
        JoinResult: {
            /** Format: uuid */
            gameId: string;
            status: components["schemas"]["JoinStatus"];
            positionId: string | null;
        };
        /**
         * @description A level from the reference data. On a game it is a range on the 0 to 7 scale (D24), which the seed's
         *     `LEVELS` carries as `from` and `to`:
         *     - `beg` Beginner, 0 to 3;
         *     - `int` Intermediate, 2 to 5;
         *     - `adv` Advanced, 4 to 6;
         *     - `elite` Elite, 6 to 7.
         *
         *     On a player's sport it is the own assessment from before the survey; the player's level is `level`.
         * @enum {string}
         */
        LevelId: "beg" | "int" | "adv" | "elite";
        /**
         * @description The person's language for the app, emails and notifications (decision D4).
         * @enum {string}
         */
        Language: "ro" | "en";
        /**
         * @description A way to sign in to an account:
         *     - `email`: with the email and a password;
         *     - `google`: with Google;
         *     - `apple`: with Apple, for the mobile apps later.
         * @enum {string}
         */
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
            /**
             * Format: date-time
             * @description When the email was confirmed, or `null` if it never was. It is set by the link from
             *     `POST /api/v1/auth/email-confirmation`, by a password reset, and from the start for accounts created with
             *     Google. While it is `null`, no notification email is sent and Google sign-in is not linked to the account.
             */
            emailConfirmedAt: string | null;
            /** @description Starts as the name from Google or Apple, or the first word of the email before "@" (decision D3). */
            firstName: string;
            /** @description Never shown to other players. */
            lastName: string | null;
            /** @description The city of the player's place (see the `places` tag). `cluj` until they set a place. */
            cityId: string;
            /** @description The town or commune the player set (`PUT /api/v1/me/place`). `null` until they set one. */
            place: components["schemas"]["Place"] | null;
            /**
             * @description The location the place was found from, kept for sorting venues by distance. `null` when the place was
             *     picked from the search, or never set. The player's own data: it never appears for other players.
             */
            location: components["schemas"]["Point"] | null;
            /** @description `all`, or a sport id. Filters Home and preselects the sport in Find a match and Organise. */
            mainSport: string;
            language: components["schemas"]["Language"];
            /**
             * @description `true` once the person picked `language` themselves: it then wins over the browser's language everywhere,
             *     in emails and notifications too. While it is `false`, the website keeps `language` in step with the
             *     browser. `false` for new accounts.
             */
            languageSetByHand: boolean;
            avatarUrl: components["schemas"]["AvatarUrl"];
            /** @description The sports the user plays. Empty until they add one in Profile. */
            sports: components["schemas"]["MySport"][];
            /**
             * @description How this account can sign in, to show on the Account sheet, each method once. With `email` in the list the
             *     account has a password, which can be changed; without it, the person can set one
             *     (`PUT /api/v1/me/password`), and `email` is then added.
             */
            signInMethods: components["schemas"]["SignInMethod"][];
            /** Format: date-time */
            createdAt: string;
        };
        MySport: {
            /** @description A sport id from the reference data. */
            sportId: string;
            /** @description The player's own assessment. `null` until they set it (decision D3). */
            levelId: components["schemas"]["LevelId"] | null;
            /** @description My level from the survey (D24), 0 to 7. `null` until I take this sport's survey. */
            level?: number | null;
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
            /**
             * @description What other players see, so the website always asks for it. Without it, the first word of the email before
             *     "@", which can be a last name. Of several words only the first is kept, with an initial or a number after it
             *     ("Andrei P."); the rest becomes the last name, which other players never see.
             */
            firstName?: string;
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
            /**
             * @description Which address the emailed link opens, Courtal's own or the venue calendar's. `courtal` when left out.
             * @enum {string}
             */
            site?: "courtal" | "management";
        };
        PasswordResetConfirmRequest: {
            /** @description The token from the emailed link. */
            token: string;
            newPassword: string;
        };
        ChangeEmailRequest: {
            /**
             * Format: email
             * @description The new address.
             */
            email: string;
        };
        SetPasswordRequest: {
            /** @description The password the account has now. Needed unless the account only signs in with Google. */
            currentPassword?: string;
            newPassword: string;
        };
        EmailConfirmationRequest: {
            /** @description The token from the emailed link. */
            token: string;
        };
        /** @description Only the fields sent are changed. */
        UpdateMeRequest: {
            /**
             * @description Of several words only the first is kept, with an initial or a number after it. The rest becomes the last
             *     name when there is none.
             */
            firstName?: string;
            /** @description An empty string clears it. */
            lastName?: string;
            /**
             * @deprecated
             * @description Use `PUT /api/v1/me/place`. Still accepted while the website moves over (COURTAL-140): it sets the place to
             *     this city and deletes any saved location.
             */
            cityId?: string;
            /** @description `all`, or a sport id. */
            mainSport?: string;
            language?: components["schemas"]["Language"];
            /** @description Send `true` together with `language` when the person picks the language themselves. */
            languageSetByHand?: boolean;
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
        /**
         * @description My place in a group. `invited`: the organiser added me from "people you played with" and I have not answered
         *     yet.
         * @enum {string}
         */
        MyGroupRole: "organiser" | "member" | "invited";
        /**
         * @description The signed-in viewer's place in the group, on the link's page. `declined`: the organiser declined my request
         *     or removed me; the page shows a plain message and no button.
         * @enum {string}
         */
        MyGroupInviteStatus: "organiser" | "member" | "requested" | "invited" | "declined";
        /**
         * @description A priority subgroup for the `rotation` rule. Shown as A, B, C and D.
         * @enum {string}
         */
        Subgroup: "a" | "b" | "c" | "d";
        /**
         * @description Who gets the spots when more members sign up than there are spots (F2):
         *     - `first_come`: sign-up order. A spot is given as soon as someone signs up, while there is one.
         *     - `rotation`: priority subgroups take turns, one game each (A, then B, then A). Members of the subgroup with
         *       priority get a spot as they sign up; at `closesAt` the rest go to the others in sign-up order. Members
         *       without a subgroup come last.
         *     - `sat_out_first`: who signed up for the previous game and did not play goes first, then sign-up order.
         *     - `reliable_first`: fewest late cancellations and no-shows in the group's games of the last 90 days first,
         *       then sign-up order.
         *     - `organiser_picks`: nobody gets a spot until the organiser moves them to playing.
         * @enum {string}
         */
        SignUpRule: "first_come" | "rotation" | "sat_out_first" | "reliable_first" | "organiser_picks";
        /**
         * @description Who gets a free spot after the reserves and the group's members did not take it (F4): `nobody` (the organiser
         *     is told, with the invite message to share), `other_group` (another of the organiser's groups of the same
         *     sport, in `lastWaveGroupId`) or `everyone` (the public list for that position, always with the organiser's
         *     approval, D2).
         * @enum {string}
         */
        LastWave: "nobody" | "other_group" | "everyone";
        /**
         * @description A moment before each game of the group: a number of days before the game's day, at a local time in
         *     Europe/Bucharest. It stays the same local time when the clocks change. `{daysBefore: 1, time: "20:00"}` is
         *     "the day before at 20:00".
         */
        SignUpTime: {
            /**
             * @description 0 is the game's day, 1 the day before, 2 two days before. The next game of a series is created 3 days
             *     before (D8), so every time comes after the game exists.
             */
            daysBefore: number;
            /** @description `HH:mm`, in 30-minute steps. */
            time: string;
        };
        /**
         * @description How each game of the group fills its spots (F2, F3, F4). The three times must be in this order: `opensAt`,
         *     then `closesAt`, then `lateAfter`, then the game's start. Sign-up never opens before the game exists (D29
         *     Q25): a game created after one of its times takes that step at once.
         */
        SignUpSettings: {
            rule: components["schemas"]["SignUpRule"];
            /**
             * @description A player who cancelled late or did not come in the previous game goes last this time. Not used with
             *     `organiser_picks`.
             */
            lastAfterLateCancel: boolean;
            /**
             * @description `rotation` only, and required with it: how many priority subgroups, from A. Left out with the other rules.
             *     Members are put into subgroups with `setGroupSubgroups`.
             */
            subgroupCount?: number;
            opensAt: components["schemas"]["SignUpTime"];
            closesAt: components["schemas"]["SignUpTime"];
            lateAfter: components["schemas"]["SignUpTime"];
            /**
             * @description How long each wave of a replacement waits for a taker before the next wave gets the offer too.
             * @enum {integer}
             */
            waveMinutes: 30 | 60 | 120;
            lastWave: components["schemas"]["LastWave"];
            /**
             * Format: uuid
             * @description With `lastWave: other_group` only, and required with it: another group of mine, of the same sport.
             */
            lastWaveGroupId?: string;
            /**
             * @description The minimum to play, optional. Left out: no minimum. At `closesAt`, when fewer players have a spot than
             *     this, the organiser included, the organiser gets `not_enough_players` and chooses to play anyway
             *     (`playAnyway`) or to cancel the game (`cancelGame`); the game sheet shows the question while
             *     `signUp.belowMinimum` is `waiting`. A game with fewer spots than `minPlayers` uses its number of spots as the
             *     minimum. 14 is the most spots of any format.
             */
            minPlayers?: number;
        };
        /** @description The "New group" sheet. */
        GroupInput: {
            name: string;
            sportId: string;
            cityId: string;
            /** @description How people with the group's link join (D2). Left out, `approval`. */
            linkJoin?: components["schemas"]["LinkJoin"];
            /** @description Left out, the defaults listed in `createGroup`. */
            signUp?: components["schemas"]["SignUpSettings"];
        };
        /** @description Only the fields sent change. `signUp` is replaced as a whole. */
        GroupUpdate: {
            name?: string;
            cityId?: string;
            linkJoin?: components["schemas"]["LinkJoin"];
            signUp?: components["schemas"]["SignUpSettings"];
        };
        GroupNextGame: {
            /** Format: uuid */
            gameId: string;
            /** Format: date-time */
            startsAt: string;
            venue: components["schemas"]["Venue"];
        };
        /**
         * @description A permanent group (F1). Private: only its members see it. `code` and `inviteLink` are `null` for everyone but
         *     the organiser, and `waitingRequests` is 0.
         */
        Group: {
            /** Format: uuid */
            id: string;
            name: string;
            sportId: string;
            cityId: string;
            organiserFirstName: string;
            /** @description Members, the organiser included. Requests and invitations do not count. */
            memberCount: number;
            myRole: components["schemas"]["MyGroupRole"];
            linkJoin: components["schemas"]["LinkJoin"];
            signUp: components["schemas"]["SignUpSettings"];
            /** @description The group link's code. Organiser only. */
            code: string | null;
            /**
             * Format: uri
             * @description The group's link, for "Share invite". Organiser only.
             */
            inviteLink: string | null;
            /** @description Requests to join waiting for the organiser. 0 for members. */
            waitingRequests: number;
            /** @description The group's next game that has not started, or `null`. */
            nextGame: components["schemas"]["GroupNextGame"] | null;
            /** Format: date-time */
            createdAt: string;
        };
        /** @description A row in "Your groups". */
        GroupSummary: {
            /** Format: uuid */
            id: string;
            name: string;
            sportId: string;
            cityId: string;
            memberCount: number;
            /** @description `organiser` or `member`; invitations are not listed here. */
            myRole: components["schemas"]["MyGroupRole"];
            /** @description For groups I organise; 0 otherwise. */
            waitingRequests: number;
        };
        /**
         * @description A member, as other members see them: first name, initial and level in the group's sport. Never contact
         *     details, last names or coordinates.
         */
        GroupMember: {
            /**
             * Format: uuid
             * @description The membership in the group, for Remove and for subgroups.
             */
            memberId: string;
            /**
             * Format: uuid
             * @description For the player's profile sheet.
             */
            userId: string;
            firstName: string;
            initial: string;
            /** @description The level in the group's sport (D24). `null` shows as "Unleveled" (D7). */
            level: number | null;
            organiser: boolean;
            /** @description The priority subgroup with the `rotation` rule; `null` without one, and with other rules. */
            subgroup: components["schemas"]["Subgroup"] | null;
            /** Format: date-time */
            joinedAt: string;
        };
        /** @description Someone who asked to join through the link and waits for the organiser ("Want to join"). */
        GroupJoinRequest: {
            /**
             * Format: uuid
             * @description For Accept and Decline.
             */
            memberId: string;
            /** Format: uuid */
            userId: string;
            firstName: string;
            initial: string;
            level: number | null;
            /** Format: date-time */
            requestedAt: string;
        };
        GroupMembers: {
            /** @description The organiser first, then by first name. */
            members: components["schemas"]["GroupMember"][];
            /** @description Organiser only, oldest first; `null` for members. */
            requests: components["schemas"]["GroupJoinRequest"][] | null;
        };
        SubgroupAssignment: {
            /** Format: uuid */
            memberId: string;
            subgroup: components["schemas"]["Subgroup"];
        };
        SetSubgroupsRequest: {
            /** @description Every member who has a subgroup. Members left out have none. */
            members: components["schemas"]["SubgroupAssignment"][];
        };
        GroupInvitationRequest: {
            /**
             * Format: uuid
             * @description Someone from `listPlayedWith`.
             */
            userId: string;
        };
        /** @description What anyone with the group's link may see. Never the members. */
        PublicGroupInvite: {
            code: string;
            /**
             * Format: uuid
             * @description For accepting or declining an invitation.
             */
            groupId: string;
            name: string;
            sportId: string;
            cityId: string;
            organiserFirstName: string;
            /** @description "Join group" with `instant`, "Ask to join" with `approval`. */
            linkJoin: components["schemas"]["LinkJoin"];
            /** @description `null` when signed out, or signed in with no place in the group. */
            myStatus: components["schemas"]["MyGroupInviteStatus"] | null;
        };
        GroupJoinResult: {
            /** Format: uuid */
            groupId: string;
            /**
             * @description `member`: in the group. `requested`: waiting for the organiser.
             * @enum {string}
             */
            status: "member" | "requested";
        };
        UnpaidGame: {
            /** Format: uuid */
            gameId: string;
            /**
             * Format: uuid
             * @description For `setPlayerPaid`.
             */
            membershipId: string;
            /** @description In the user's language. */
            title: string;
            /** Format: date-time */
            startsAt: string;
            /** @description The share asked for, in whole RON, as in the game's cost split. */
            amountRon: number;
            /** Format: date-time */
            requestedAt: string;
        };
        UnpaidMember: {
            /** Format: uuid */
            memberId: string;
            /** Format: uuid */
            userId: string;
            firstName: string;
            initial: string;
            totalRon: number;
            /** @description Oldest game first. */
            games: components["schemas"]["UnpaidGame"][];
        };
        GroupUnpaid: {
            /** @description Everything the group's members have not paid. */
            totalRon: number;
            /** @description Members who owe something, largest total first. */
            members: components["schemas"]["UnpaidMember"][];
        };
        GameSignUpRequest: {
            /** @description With positions on, the position I sign up for; `null` when positions are off. */
            positionId?: string | null;
        };
        /**
         * @description `not_open`: before `opensAt`. `open`: members sign up; the list is provisional. `decided`: after `closesAt`;
         *     signing up now goes to the end of the reserves.
         * @enum {string}
         */
        SignUpState: "not_open" | "open" | "decided";
        /**
         * @description Why a player has their place on the list. The client writes the text, for example:
         *     - `organiser`: the organiser's own spot;
         *     - `priority_group`: "Priority group A" (the subgroup with priority this game, `rotation`);
         *     - `sign_up_order`: "Signed up at 18:04";
         *     - `sat_out_last_time`: "Sat out last time";
         *     - `most_reliable`: "No late cancellations" (`reliable_first`);
         *     - `cancelled_late_last_time`: "Cancelled late last time" (or did not come, `lastAfterLateCancel`);
         *     - `no_subgroup`: "Not in a priority group" (`rotation`);
         *     - `signed_up_after_close`: "Signed up after the list was decided";
         *     - `moved_by_organiser`: "Moved by you";
         *     - `took_offered_spot`: "Took a free spot";
         *     - `joined_from_link`: "Joined from the game's link" (someone who is not a member, through the game's link or
         *       the open list).
         *
         *     Visible to the organiser only; a player sees their own (`GameDetail.signUp.myReason`).
         * @enum {string}
         */
        SignUpReason: "organiser" | "priority_group" | "sign_up_order" | "sat_out_last_time" | "most_reliable" | "cancelled_late_last_time" | "no_subgroup" | "signed_up_after_close" | "moved_by_organiser" | "took_offered_spot" | "joined_from_link";
        /**
         * @description Sign-up for a game of a group, as I see it on the game sheet. Only my own place and reason, never anyone
         *     else's.
         */
        GameSignUp: {
            state: components["schemas"]["SignUpState"];
            /** Format: date-time */
            opensAt: string;
            /** Format: date-time */
            closesAt: string;
            /**
             * Format: date-time
             * @description Leaving after this counts as a late cancellation ("Cancelling now counts as late").
             */
            lateAfter: string;
            /** @description With `rotation`, the subgroup with priority this game; otherwise `null`. */
            prioritySubgroup: components["schemas"]["Subgroup"] | null;
            /** @description The position I signed up for; `null` when positions are off or I have not signed up. */
            myPositionId: string | null;
            /** @description Why I have my place; `null` before the list is decided or when I have not signed up. */
            myReason: components["schemas"]["SignUpReason"] | null;
            /**
             * @description The organiser's only; `null` for everyone else. Whether the game closed below the group's `minPlayers`
             *     and what the organiser answered:
             *     - `waiting`: at `closesAt` fewer players had a spot than the minimum, and the organiser has not answered.
             *       The sheet shows "Play anyway" (`playAnyway`) and "Cancel the game" (`cancelGame`).
             *     - `playing`: the organiser chose "Play anyway". The question is not asked again for this game.
             *     - `null`: no minimum, the minimum was reached, or sign-up has not closed yet.
             *
             *     Cancelling answers it too: the game is then `cancelled`. Players who find a spot later do not change it.
             * @enum {string|null}
             */
            belowMinimum: "waiting" | "playing" | null;
        };
        /** @description A member on the organiser's list. First name, initial and level only. */
        SignUpPerson: {
            /** Format: uuid */
            membershipId: string;
            /**
             * Format: uuid
             * @description `null` for a friend the organiser added by name.
             */
            userId: string | null;
            firstName: string;
            initial: string;
            level: number | null;
            subgroup: components["schemas"]["Subgroup"] | null;
        };
        /**
         * @description A member who left the game or said "Not this week" after signing up. `lateCancel` is visible to the organiser
         *     only.
         */
        SignUpLeaver: {
            /** Format: uuid */
            membershipId: string;
            /** Format: uuid */
            userId: string | null;
            firstName: string;
            initial: string;
            level: number | null;
            subgroup: components["schemas"]["Subgroup"] | null;
            /** @description The position they had signed up for; `null` when positions are off. */
            positionId: string | null;
            /** Format: date-time */
            leftAt: string;
            /** @description They had a spot and left after `lateAfter`, so their attendance is `late_cancel`. */
            lateCancel: boolean;
        };
        /** @description A place in "Playing" or "Reserves". */
        SignUpEntry: {
            /**
             * Format: uuid
             * @description For moving the player, attendance and Paid.
             */
            membershipId: string;
            /**
             * Format: uuid
             * @description `null` for a friend the organiser added by name.
             */
            userId: string | null;
            firstName: string;
            initial: string;
            level: number | null;
            subgroup: components["schemas"]["Subgroup"] | null;
            /** @description `null` when positions are off. */
            positionId: string | null;
            /** @description The place in its list, from 1. Among the reserves, the number the player sees. */
            place: number;
            reason: components["schemas"]["SignUpReason"];
            /**
             * Format: date-time
             * @description `null` for the organiser and for friends added by name.
             */
            signedUpAt: string | null;
        };
        /**
         * @description `running`: the waves go on. `no_taker`: every wave passed and nobody took the spot.
         * @enum {string}
         */
        ReplacementStatus: "running" | "no_taker";
        /** @description The waves for one free spot (F4). */
        Replacement: {
            /** Format: uuid */
            offerId: string;
            positionId: string | null;
            status: components["schemas"]["ReplacementStatus"];
            /** @description 1 the reserves, 2 the group's members, 3 the group's `lastWave`. */
            wave: number;
            /** Format: date-time */
            startedAt: string;
            /**
             * Format: date-time
             * @description When the next wave gets the offer; `null` in the last wave.
             */
            nextWaveAt: string | null;
        };
        /**
         * @description The organiser's list for a game of a group. Organiser only: the reasons, late cancellations and attendance
         *     are never shown to other players.
         */
        SignUpList: {
            /** Format: uuid */
            gameId: string;
            /** Format: uuid */
            groupId: string;
            rule: components["schemas"]["SignUpRule"];
            state: components["schemas"]["SignUpState"];
            /** Format: date-time */
            opensAt: string;
            /** Format: date-time */
            closesAt: string;
            /** Format: date-time */
            lateAfter: string;
            prioritySubgroup: components["schemas"]["Subgroup"] | null;
            /** @description Who plays, the organiser included, in order. */
            playing: components["schemas"]["SignUpEntry"][];
            /** @description The reserves, in order; the first one is offered the next free spot first. */
            reserves: components["schemas"]["SignUpEntry"][];
            /**
             * @description Members who signed up, or had a place among the reserves or a spot, and then left or said "Not this week".
             *     Their status is `declined_week`. Most recent first.
             */
            left: components["schemas"]["SignUpLeaver"][];
            /** @description Members who said "Not this week" without having signed up. */
            notThisWeek: components["schemas"]["SignUpPerson"][];
            /** @description Members who have not signed up or said no yet. */
            notAnswered: components["schemas"]["SignUpPerson"][];
            /**
             * @description Free spots that no replacement is offering yet, per position: show "Find a replacement" where `open` is
             *     more than 0. A spot with a replacement running is not counted here; it is in `replacements`.
             */
            openPositions: components["schemas"]["OpenPosition"][];
            /** @description Replacements running or that found no taker, newest first. */
            replacements: components["schemas"]["Replacement"][];
        };
        MoveSignUpRequest: {
            /** @enum {string} */
            to: "playing" | "reserves";
            /** @description With positions on, the position to play in when moving to playing. Left out, the player's own. */
            positionId?: string | null;
        };
        StartReplacementRequest: {
            /** @description The free spot's position; `null` when positions are off. */
            positionId: string | null;
        };
        /**
         * @description A free spot offered to me (F4). Earlier waves keep the offer when the next wave gets it too; the first person
         *     to take it gets the spot.
         */
        SpotOffer: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            gameId: string;
            /** @description In the user's language. */
            title: string;
            sportId: string;
            venue: components["schemas"]["Venue"];
            /** Format: date-time */
            startsAt: string;
            /** @description `null` when positions are off. */
            positionId: string | null;
            /** @description The wave that reached me. */
            wave: number;
            /**
             * Format: date-time
             * @description When more people get the offer; `null` in the last wave.
             */
            nextWaveAt: string | null;
            /**
             * Format: date-time
             * @description When the offer ends if nobody takes it, which is the game's start.
             */
            expiresAt: string;
            /**
             * @description Whether taking it only asks for the spot, because the organiser accepts each player. Then the first person
             *     to take it does not have it yet.
             */
            asksOrganiser?: boolean;
        };
        /**
         * @description Whether a player came (F5). `came`, `no_show` (did not come) or `late_cancel` (left after the group's
         *     `lateAfter`, or less than `lateCancelHours` before the start of a game outside a group). Visible to the
         *     organiser only; a player sees their own (D29 Q7).
         * @enum {string}
         */
        Attendance: "came" | "no_show" | "late_cancel";
        SetAttendanceRequest: {
            attendance: components["schemas"]["Attendance"];
        };
        /**
         * @description A venue that uses the calendar (decision D31). Not a `Venue`, which is Courtal's public list of places; it can
         *     point to one.
         */
        ManagedVenue: {
            /** Format: uuid */
            id: string;
            slug: components["schemas"]["ManagedVenueSlug"];
            name: string;
            /** @description In the venue's order. Courts taken out are not listed. */
            courts: components["schemas"]["ManagedCourt"][];
            openingHours: components["schemas"]["OpeningHours"];
            /** @description From today on, soonest first. */
            closedDays: components["schemas"]["ClosedDay"][];
            bookingRules: components["schemas"]["ManagedBookingRules"];
            prices: components["schemas"]["ManagedPrices"];
            whatsapp: components["schemas"]["ManagedVenueWhatsApp"];
            appBookings: components["schemas"]["ManagedVenueAppBookings"];
            /**
             * @description Whether the venue is in Courtal's public list. Until it is, players cannot find it in the app, also when
             *     `appBookings` is on.
             */
            listed: boolean;
            /** @description What the venue tells players about itself. `null` when it wrote nothing. */
            about: string | null;
        };
        /**
         * @description The venue's link name, unique among the venues that use the calendar: the word in its WhatsApp message
         *     ("Rezervare demo"). Lowercase letters, digits and hyphens.
         */
        ManagedVenueSlug: string;
        ManagedCourt: {
            /**
             * @description Changes with the court. Always there when read. Send back the one it was read with; without it, the
             *     change is saved whatever is there now (COURTAL-376).
             */
            version?: string;
            /** Format: uuid */
            id: string;
            name: string;
            /** @description What can be played on it, as in the reference data. */
            sportIds: string[];
            /** @description `null` when the admin did not say. */
            surface: components["schemas"]["CourtSurface"] | null;
            /** @description Covered or not. `null` when the admin did not say. */
            indoor: boolean | null;
            /** Format: int32 */
            pricePerHourRon: number;
            /** @description Its own hours. `null` when it has the venue's. */
            openingHours: components["schemas"]["OpeningHours"] | null;
        };
        ManagedCourtInput: {
            /**
             * @description Changes with the court. Always there when read. Send back the one it was read with; without it, the
             *     change is saved whatever is there now (COURTAL-376).
             */
            version?: string;
            /** @description Not the name of another court in use, whatever its capitals. */
            name: string;
            /** @description Ids from the reference data, each once. */
            sportIds: string[];
            /** @description Left out or `null` when not said. */
            surface?: components["schemas"]["CourtSurface"] | null;
            /** @description Covered or not. Left out or `null` when not said. */
            indoor?: boolean | null;
            /**
             * Format: int32
             * @description In whole RON.
             */
            pricePerHourRon: number;
            /** @description Its own hours. Left out or `null` for the venue's. */
            openingHours?: components["schemas"]["OpeningHoursInput"] | null;
        };
        ManagedVenueAbout: {
            /** @description Empty takes it away. */
            about: string;
        };
        ManagedVenueAppBookings: {
            enabled: boolean;
        };
        VenueCourtBooking: {
            /** @description The sports its courts can be booked for. */
            sportIds: string[];
            rules: components["schemas"]["ManagedBookingRules"];
            /**
             * Format: int32
             * @description How many courts can be booked, without those closed on every one of the next seven days, unless all are.
             */
            courtCount: number;
            /**
             * Format: int32
             * @description How many of them are covered. `null` while the venue has not said so for each one.
             */
            coveredCourts: number | null;
            /** @description The courts' surfaces, each once. Empty while the venue has not said. */
            surfaces: components["schemas"]["CourtSurface"][];
            /**
             * Format: int32
             * @description The lowest price of an hour in the next seven days, without a membership. `null` when no court is open in
             *     them.
             */
            priceFromRon: number | null;
            openingHours: components["schemas"]["OpeningHours"];
            /** @description The venue's own words about itself, as plain text. `null` when it wrote none. */
            about: string | null;
        };
        CourtTimes: {
            /** Format: date */
            day: string;
            sportId: string;
            /** Format: int32 */
            lengthMinutes: number;
            /**
             * Format: date
             * @description The last day of my membership ("abonament") when it is valid on this day, so the prices are a member's.
             *     `null` otherwise.
             */
            memberUntil: string | null;
            times: components["schemas"]["CourtTime"][];
        };
        CourtTime: {
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt: string;
            /**
             * Format: int32
             * @description What this booking costs, in whole RON. `null` when every court is taken then.
             */
            priceRon: number | null;
        };
        CourtAlertInput: {
            venueId: string;
            sportId: string;
            /** Format: date-time */
            startsAt: string;
            /** Format: int32 */
            lengthMinutes: number;
        };
        CourtAlert: {
            /** Format: uuid */
            id: string;
            venueId: string;
            venueName: string;
            sportId: string;
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt: string;
            /** Format: int32 */
            lengthMinutes: number;
        };
        MyPlan: {
            /** @enum {string} */
            kind: "game" | "court";
            /** @description The game's name in my language. Null for a court. */
            title: string | null;
            venueName: string | null;
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt: string;
        };
        MyCourtBookingInput: {
            venueId: string;
            sportId: string;
            /** Format: date-time */
            startsAt: string;
            /** Format: int32 */
            lengthMinutes: number;
            /**
             * Format: int32
             * @description The price the player saw. If it has changed, nothing is booked (`price-changed`).
             */
            priceRon: number;
            /** Format: uuid */
            idempotencyKey: string;
        };
        MyCourtBookingMove: {
            /** Format: date-time */
            startsAt: string;
            /** Format: int32 */
            lengthMinutes: number;
            /**
             * Format: int32
             * @description The price the player saw for the new time.
             */
            priceRon: number;
        };
        MyCourtBooking: {
            /** Format: uuid */
            id: string;
            /** @description The venue in Courtal's list, for its sheet. `null` when it is not in it. */
            venueId: string | null;
            venueName: string;
            courtName: string;
            sportId: string;
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt: string;
            /** Format: int32 */
            lengthMinutes: number;
            /**
             * Format: int32
             * @description In whole RON, paid at the venue. Kept from when it was booked or last moved.
             */
            priceRon: number;
            /** @description Whether the price is a member's ("abonament"). */
            member: boolean;
            /** @description Whether the venue marked it as paid. A cancelled one stays paid until the venue gave the money back. */
            paid: boolean;
            /** @enum {string} */
            status: "confirmed" | "cancelled";
            /**
             * @description `null` while it is confirmed.
             * @enum {string|null}
             */
            cancelledBy: "me" | "venue" | null;
            /**
             * Format: date-time
             * @description Until when I can move or cancel it myself.
             */
            changeUntil: string;
            /**
             * Format: uuid
             * @description My game this court is booked for, if it is still to be played.
             */
            gameId: string | null;
        };
        MyCourtBookingsPage: {
            items: components["schemas"]["MyCourtBooking"][];
            nextCursor: string | null;
        };
        MyWhatsApp: {
            /**
             * Format: date-time
             * @description `null` when no number is linked.
             */
            linkedAt: string | null;
            /** @description Whether a number can be linked now. When `false`, `startWhatsAppLink` answers 503. */
            available: boolean;
            /** @description Whether bookings are reminded on WhatsApp. `true` while no number is linked. */
            reminders: boolean;
        };
        WhatsAppReminders: {
            enabled: boolean;
        };
        VoiceAssistant: {
            /** @description Whether this account has the assistant at all. When `false`, do not show its button. */
            available: boolean;
            /** @description How long I can still talk this week, Monday to Sunday in Europe/Bucharest. 0 at any limit. */
            secondsLeft: number;
            /**
             * @description The limit that is reached, if one is.
             *     - `week`: my talking time of this week.
             *     - `month`: my amount of this month, together with the WhatsApp bot.
             *     - `everyone`: today's amount for all of Courtal.
             * @enum {string|null}
             */
            limit: "week" | "month" | "everyone" | null;
            /**
             * Format: date
             * @description The day it starts again, when a limit is reached.
             */
            resumesOn: string | null;
        };
        VoiceOffer: {
            /** @description The browser's WebRTC offer. */
            sdp: string;
            /**
             * @description Where the player is, when the browser already lets Courtal know: the assistant then looks in that city
             *     instead of asking which one. Not stored, and not passed on.
             */
            location?: components["schemas"]["Point"];
        };
        VoiceMessage: {
            text: string;
        };
        VoiceReply: {
            agreed: boolean;
        };
        VoiceAnswer: {
            /** Format: uuid */
            id: string;
            /** @description The WebRTC answer to set as the remote description. */
            sdp: string;
            /** @description The conversation ends by itself after this long at the latest. */
            secondsLeft: number;
        };
        VoiceConversation: {
            /** Format: uuid */
            id: string;
            /**
             * Format: date-time
             * @description `null` while it goes on.
             */
            endedAt: string | null;
            /**
             * @description - `finished`: I stopped it, or said goodbye.
             *     - `time`: this week's talking time is over.
             *     - `spent`: the month's amount, or today's for everyone, is spent.
             *     - `off-topic`: too many questions that had nothing to do with Courtal.
             *     - `failed`: the connection was lost.
             * @enum {string|null}
             */
            endedBecause: "finished" | "time" | "spent" | "off-topic" | "failed" | null;
        };
        WhatsAppLink: {
            /** Format: uri */
            url: string;
            /** Format: date-time */
            expiresAt: string;
        };
        CourtMembers: {
            members: components["schemas"]["CourtMember"][];
        };
        /** @description A customer with a membership ("abonament") at a venue (COURTAL-298). */
        CourtMember: {
            /**
             * @description Changes with the member. Always there when read. Send back the one it was read with; without it, the
             *     change is saved whatever is there now (COURTAL-376).
             */
            version?: string;
            /** Format: uuid */
            id: string;
            name: string;
            /** @description With `+` and the country code. A member is known by it. */
            phone: string;
            /** Format: date */
            firstDay: string;
            /**
             * Format: date
             * @description The last day it is valid.
             */
            lastDay: string;
        };
        CourtMemberInput: {
            /**
             * @description Changes with the member. Always there when read. Ignored for a new one. Send back the one it was read
             *     with; without it, the change is saved whatever is there now (COURTAL-376).
             */
            version?: string;
            name: components["schemas"]["CustomerName"];
            /** @description Typed as people write it, as in a booking. */
            phone: string;
            /** Format: date */
            firstDay: string;
            /**
             * Format: date
             * @description Not before `firstDay`.
             */
            lastDay: string;
        };
        MemberPricesCheck: {
            /** @description The member's number, and the one they had before when it changed. */
            phones: string[];
            /** @description Gives the bookings the new price. Only counts them when left out. */
            change?: boolean;
        };
        MemberPrices: {
            /**
             * Format: int32
             * @description How many coming unpaid bookings would cost something else.
             */
            bookings: number;
            /**
             * Format: int32
             * @description What they cost together.
             */
            nowRon: number;
            /**
             * Format: int32
             * @description What they cost together with the membership as it is now.
             */
            newRon: number;
        };
        /** @description What an hour costs at a venue (COURTAL-269). */
        ManagedPrices: {
            /**
             * @description Changes with the prices. Always there when they are read. Send back the one they were read with; without it,
             *     they are replaced whatever they are now.
             */
            version?: string;
            prices: components["schemas"]["ManagedPrice"][];
            /** @description Added on top of the price, for example for floodlights in the hours after dark. */
            extras: components["schemas"]["ManagedPriceExtra"][];
        };
        ManagedPrice: {
            /** @description Only these courts. Empty for every court. */
            courtIds: string[];
            /** @description Each once. */
            weekdays: ("mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun")[];
            /** @description `HH:mm` in Romania, in 30-minute steps. */
            fromTime: string;
            /** @description Later than `fromTime`. `24:00` is midnight at the end of the day. */
            toTime: string;
            /**
             * Format: date
             * @description The first day it counts, or `null` for no limit.
             */
            firstDay: string | null;
            /**
             * Format: date
             * @description The last day it counts, or `null` for no limit.
             */
            lastDay: string | null;
            /**
             * Format: int32
             * @description In whole RON.
             */
            perHourRon: number;
            /**
             * Format: int32
             * @description What someone with a membership ("abonament") pays. `null` when it is the same.
             */
            memberPerHourRon: number | null;
        };
        ManagedPriceExtra: {
            /** @description Only these courts. Empty for every court. */
            courtIds: string[];
            /** @description Each once. */
            weekdays: ("mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun")[];
            /** @description `HH:mm` in Romania, in 30-minute steps. */
            fromTime: string;
            /** @description Later than `fromTime`. `24:00` is midnight at the end of the day. */
            toTime: string;
            /**
             * Format: date
             * @description The first day it counts, or `null` for no limit.
             */
            firstDay: string | null;
            /**
             * Format: date
             * @description The last day it counts, or `null` for no limit.
             */
            lastDay: string | null;
            /**
             * Format: int32
             * @description In whole RON, for members too.
             */
            perHourRon: number;
        };
        /**
         * @description Clay ("Zgură"), hard ("Hard") and grass ("Iarbă") are the three in the approved design, for tennis. The other
         *     sports add artificial grass ("Gazon sintetic"), parquet ("Parchet"), asphalt ("Asfalt") and sand ("Nisip")
         *     (COURTAL-241).
         * @enum {string}
         */
        CourtSurface: "clay" | "hard" | "grass" | "artificial_grass" | "parquet" | "asphalt" | "sand";
        ManagedCourtSaved: {
            court: components["schemas"]["ManagedCourt"];
            outside: components["schemas"]["BookingsOutside"];
        };
        CourtOrder: {
            courtIds: string[];
        };
        /** @description Local times in Romania, which stay the same when the clocks change. */
        OpeningHours: {
            /**
             * @description Changes with the hours. Always there when read. Send back the one it was read with; without it, the
             *     change is saved whatever is there now (COURTAL-376).
             */
            version?: string;
            /** @description The seven days, Monday first. */
            days: components["schemas"]["OpeningDay"][];
        };
        OpeningHoursInput: {
            /**
             * @description Changes with the hours. Always there when read. Ignored in a court's own hours: the court's counts. Send
             *     back the one it was read with; without it, the change is saved whatever is there now (COURTAL-376).
             */
            version?: string;
            /** @description Each of the seven days exactly once. */
            days: components["schemas"]["OpeningDay"][];
        };
        OpeningDay: {
            /**
             * @description As in the reference data.
             * @enum {string}
             */
            weekday: "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
            /** @description Earliest first, and they never overlap. Two entries make a midday break, and none means closed. */
            hours: components["schemas"]["OpeningInterval"][];
        };
        OpeningInterval: {
            /** @description `HH:mm`, in 30-minute steps. */
            opensAt: string;
            /**
             * @description Later than `opensAt`. `24:00` is midnight at the end of the day. A venue open until 02:00 has `24:00` here and
             *     00:00 to 02:00 on the next day.
             */
            closesAt: string;
        };
        OpeningHoursSaved: {
            openingHours: components["schemas"]["OpeningHours"];
            outside: components["schemas"]["BookingsOutside"];
        };
        /** @description Bookings that have not ended and are now outside the opening hours or on a closed day. They stay as they are. */
        BookingsOutside: {
            /**
             * Format: int32
             * @description How many there are.
             */
            count: number;
            /** @description The first 50, soonest first. */
            bookings: components["schemas"]["CourtBooking"][];
        };
        ClosedDay: {
            /** Format: uuid */
            id: string;
            /** Format: date */
            date: string;
            /**
             * Format: uuid
             * @description The one court that is closed, or `null` for the whole venue.
             */
            courtId: string | null;
            reason: string | null;
        };
        ClosedDayInput: {
            /**
             * Format: date
             * @description Today or later.
             */
            date: string;
            /**
             * Format: date
             * @description The last day, for several in a row, at most a year after the first. Leave it out for one day.
             */
            until?: string;
            /**
             * Format: uuid
             * @description Only this court. Leave it out for the whole venue.
             */
            courtId?: string;
            reason?: string;
        };
        ClosedDaySaved: {
            closedDays: components["schemas"]["ClosedDay"][];
            /** @description Only the bookings on the days and court just closed. */
            outside: components["schemas"]["BookingsOutside"];
        };
        ClosedDaysToReopen: {
            closedDayIds: string[];
        };
        /**
         * @description For players' bookings, not for admins. A new venue starts with 60, 90 and 120 minutes, a start every 30
         *     minutes, at least 60 minutes before, up to 14 days ahead, and cancelling until 4 hours before. Every booking is
         *     confirmed at once; a venue that approves each one waits for decision D33.
         */
        ManagedBookingRules: {
            /**
             * @description Changes with the rules. Always there when read. Send back the one it was read with; without it, the
             *     change is saved whatever is there now (COURTAL-376).
             */
            version?: string;
            /**
             * Format: int32
             * @description Bookings start on this grid, counted from midnight. 30 means 18:00, 18:30, 19:00.
             * @enum {integer}
             */
            slotStepMinutes: 15 | 30 | 60;
            /** @description The lengths a player can book, shortest first. The calendar's panel offers the same ones. */
            lengthsMinutes: number[];
            /**
             * Format: int32
             * @description How long before the start a booking can still be made.
             */
            minNoticeMinutes: number;
            /**
             * Format: int32
             * @description How many days ahead a booking can be made. 0 is only today.
             */
            maxDaysAhead: number;
            /**
             * Format: int32
             * @description How long before the start the player can still cancel through the bot.
             */
            cancelNoticeMinutes: number;
        };
        ManagedVenueWhatsApp: {
            enabled: boolean;
            /**
             * Format: uri
             * @description The link to share, which opens WhatsApp with the venue's message typed in. `null` while the server has no
             *     WhatsApp number set.
             */
            link: string | null;
        };
        ManagedVenueWhatsAppInput: {
            enabled: boolean;
        };
        Schedule: {
            /**
             * @description The columns, in the venue's order: the courts in use, or the one asked for. A court that was taken out is
             *     here only when it has a booking on these days, with `active: false`.
             */
            courts: components["schemas"]["ScheduleCourt"][];
            /** @description When each of these courts is open, day by day. One entry per court and day. */
            days: components["schemas"]["ScheduleCourtDay"][];
            /** @description Soonest first. */
            bookings: components["schemas"]["CourtBooking"][];
            /** @description Soonest first. */
            blocks: components["schemas"]["CourtBlock"][];
            /**
             * @description Players who do not know that the venue moved or cancelled their booking, because no message could reach
             *     them, whatever days were asked for. Soonest first. `playerWasCalled` takes one out.
             */
            playersToCall: components["schemas"]["PlayerToCall"][];
            /** @description The cancelled bookings of these days, soonest first. `restoreCourtBooking` brings one back. */
            cancelled: components["schemas"]["CourtBooking"][];
            /**
             * @description What players did on WhatsApp or in the app that nobody at the venue has seen yet, whatever days were asked
             *     for: the last thing for each booking, newest first, until its time has passed. `playerChangesSeen` takes
             *     them out.
             */
            playerChanges: components["schemas"]["PlayerChange"][];
            /**
             * @description What was taken at the venue on each of these days, for bookings on any day and on any court, with what was
             *     given back taken off. A day without any is not here.
             */
            taken?: components["schemas"]["TakenMoney"][];
        };
        /** @description In RON. Below zero when more was given back than taken. */
        TakenMoney: {
            /** Format: date */
            day: string;
            /** Format: int32 */
            cashRon: number;
            /** Format: int32 */
            cardRon: number;
            /**
             * Format: int32
             * @description Marked as paid without saying how.
             */
            otherRon: number;
        };
        PlayerChange: {
            /** @enum {string} */
            change: "booked" | "moved" | "cancelled";
            /**
             * Format: date-time
             * @description When. Send it back to say it was seen.
             */
            at: string;
            booking: components["schemas"]["CourtBooking"];
        };
        SeenPlayerChanges: {
            changes: {
                /** Format: uuid */
                bookingId: string;
                /** Format: date-time */
                at: string;
            }[];
        };
        CourtBookingRestore: {
            /** Format: int32 */
            version: number;
        };
        /**
         * @description What the venue collected for a booking, in RON. It stays when the price changes and when the booking is
         *     cancelled: less than `priceRon` leaves the difference to collect, and more, or anything on a cancelled booking,
         *     is to give back. Paid one way and given back the other, one of them is below zero, and their sum never is.
         */
        CollectedMoney: {
            /** Format: int32 */
            cashRon: number;
            /** Format: int32 */
            cardRon: number;
            /**
             * Format: int32
             * @description Marked as paid without saying how.
             */
            otherRon: number;
        };
        /**
         * @description How it was paid, which also marks it as paid.
         * @enum {string}
         */
        PaidWith: "cash" | "card";
        /**
         * Format: int32
         * @description The staff's own price for the whole booking, in RON, instead of the venue's.
         */
        OwnPrice: number;
        /** @description Only for the staff; its player never gets it. An empty text takes it off. */
        BookingNote: string;
        PlayerToCall: {
            /** Format: uuid */
            bookingId: string;
            /** @enum {string} */
            change: "moved" | "cancelled" | "restored";
            customerName: string | null;
            customerPhone: string;
            /** @description Where the booking is now, or was when it was cancelled. */
            courtName: string;
            /**
             * Format: date-time
             * @description When it is now, or was when it was cancelled.
             */
            startsAt: string;
        };
        ScheduleCourt: {
            /** Format: uuid */
            id: string;
            name: string;
            active: boolean;
        };
        ScheduleCourtDay: {
            /** Format: uuid */
            courtId: string;
            /** Format: date */
            date: string;
            /** @description The court's own hours or the venue's, with closed days already taken out. Empty means closed. */
            hours: components["schemas"]["OpeningInterval"][];
            /** @description The reason of the closed day, when there is one. */
            closedReason: string | null;
        };
        /**
         * @description A booking of a court in the venue calendar. The customer's name and phone are for this venue's admins only: no
         *     other Courtal answer ever has them.
         */
        CourtBooking: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            courtId: string;
            /** @description So a search result can say where, also for a court that was taken out. */
            courtName: string;
            sportId: string;
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt: string;
            /** Format: int32 */
            lengthMinutes: number;
            /** @description `null` once the customer's data was deleted. */
            customerName: string | null;
            /** @description With `+` and the country code. `null` when the admin left it out, or once it was deleted. */
            customerPhone: string | null;
            /**
             * Format: int32
             * @description In whole RON, kept from when it was booked; a later change of prices does not change it.
             */
            priceRon: number;
            /** @description Whether the price is a member's ("abonament"). */
            member: boolean;
            paid: boolean;
            /** @description "Nu a venit". */
            noShow: boolean;
            /**
             * @description Only a `confirmed` booking holds the court. More values may come with decision D33.
             * @enum {string}
             */
            status: "confirmed" | "cancelled";
            /**
             * @description Made by an admin, by a player through the WhatsApp bot, or by a player in the app. Players hear about changes.
             * @enum {string}
             */
            source: "manual" | "whatsapp" | "app";
            /**
             * Format: int32
             * @description Goes up with every change. Send it back when changing or cancelling the booking.
             */
            version: number;
            /**
             * Format: uuid
             * @description The same on every week of a booking that repeats; `null` for one that does not.
             */
            seriesId: string | null;
            /** @description The staff's own note. The player never gets it. */
            note: string | null;
            /** Format: date-time */
            addedAt: string;
            /**
             * @description The first name of the staff member who added it. `null` when its player made it (`source`), and when it is
             *     not known any more.
             */
            addedBy: string | null;
            /**
             * Format: date-time
             * @description The last change, a cancellation included. `null` when nothing changed.
             */
            changedAt: string | null;
            /** @description The first name of the staff member who made the last change, when known. */
            changedBy: string | null;
            /** @description Whether its player made the last change. */
            changedByPlayer: boolean;
            /**
             * @description How it was paid. `null` when it is not, when it was paid in both ways, or when nobody said.
             * @enum {string|null}
             */
            paidWith: "cash" | "card" | null;
            collected: components["schemas"]["CollectedMoney"];
            /**
             * @description Whether `priceRon` is the staff's own instead of the venue's price. It stays when the staff move the
             *     booking; when its player does, it is the venue's again.
             */
            ownPrice: boolean;
            /**
             * Format: int32
             * @description For a cancelled booking that repeats: how many of the next ones were cancelled together with it and still
             *     are. `null` when none.
             */
            nextCancelled?: number | null;
            /** @description Every time money was taken or given back for it, oldest first. Left out when there was none. */
            money?: components["schemas"]["MoneyMove"][];
        };
        /** @description Money taken for a booking, in RON, or below zero when it was given back or marked as not paid after all. */
        MoneyMove: {
            /** Format: date-time */
            at: string;
            /** @description The first name of the staff member. `null` when it is not known. */
            by: string | null;
            /** Format: int32 */
            cashRon: number;
            /** Format: int32 */
            cardRon: number;
            /** Format: int32 */
            otherRon: number;
        };
        CourtBookingInput: {
            customerName: components["schemas"]["CustomerName"];
            customerPhone?: components["schemas"]["CustomerPhoneInput"];
            /** Format: uuid */
            courtId: string;
            /** @description Needed only when the court has several sports. */
            sportId?: string;
            /** Format: date-time */
            startsAt: string;
            lengthMinutes: components["schemas"]["CourtBookingLength"];
            /** @description Not paid when left out. */
            paid?: boolean;
            note?: components["schemas"]["BookingNote"];
            paidWith?: components["schemas"]["PaidWith"];
            priceRon?: components["schemas"]["OwnPrice"];
        };
        /** @description The `version`, and only what changes. */
        CourtBookingPatch: {
            /** Format: int32 */
            version: number;
            customerName?: components["schemas"]["CustomerName"];
            customerPhone?: components["schemas"]["CustomerPhoneInput"];
            /** Format: uuid */
            courtId?: string;
            /** @description Needed only when the booking moves to a court that does not have its sport and has several others. */
            sportId?: string;
            /** Format: date-time */
            startsAt?: string;
            lengthMinutes?: components["schemas"]["CourtBookingLength"];
            /** @description `true`: what was still to collect came in. `false`: nothing was collected after all. */
            paid?: boolean;
            noShow?: boolean;
            note?: components["schemas"]["BookingNote"];
            paidWith?: components["schemas"]["PaidWith"];
            priceRon?: components["schemas"]["OwnPrice"];
            /** @description Goes back to the venue's price, of today. Not together with `priceRon`. */
            usualPrice?: boolean;
            /**
             * @description The player has back what was collected above the price, or all of it when the booking is cancelled. On a
             *     cancelled booking nothing else can change.
             */
            gaveBack?: boolean;
            /**
             * @description With `gaveBack`: how the money went back, which can be another way than it came. That way is then below zero
             *     in `collected`. Left out, it comes off the cash first.
             * @enum {string}
             */
            gaveBackWith?: "cash" | "card";
            /** @description Also for the next weeks of a booking that repeats. Only this one when left out. */
            following?: boolean;
            skip?: components["schemas"]["SkippedDays"];
        };
        CourtBookingCancel: {
            /** Format: int32 */
            version: number;
            /** @description Also the next weeks of a booking that repeats. Only this one when left out. */
            following?: boolean;
        };
        /**
         * @description The days of the weeks to leave out, as `POST /api/v1/management/bookings/weeks` listed them, usually the
         *     ones that are taken.
         */
        SkippedDays: string[];
        /** @description Either `until`, for a new booking that repeats, or `bookingId`, for a change from one week on. */
        BookingWeeksCheck: {
            /** Format: uuid */
            courtId: string;
            /**
             * Format: date-time
             * @description The first week's start, or the new start of `bookingId`.
             */
            startsAt: string;
            lengthMinutes: components["schemas"]["CourtBookingLength"];
            /**
             * Format: date
             * @description The last day it may be on, from a week to a year after the first one.
             */
            until?: string;
            /** Format: uuid */
            bookingId?: string;
        };
        BookingWeek: {
            /** Format: date */
            day: string;
            /** Format: date-time */
            startsAt: string;
            /** @description Whether the court is free for the whole time. */
            free: boolean;
            /** @description Whether the court is open for the whole time. An admin can still book it when it is closed. */
            open: boolean;
            /**
             * Format: int32
             * @description What was collected for the booking of this week. 0 for a new one.
             */
            collectedRon: number;
        };
        BookingWeeks: {
            weeks: components["schemas"]["BookingWeek"][];
        };
        WeeklyBookingsInput: {
            /**
             * Format: uuid
             * @description Made by the caller. Sending the same one again answers with what it saved.
             */
            seriesId: string;
            customerName: components["schemas"]["CustomerName"];
            customerPhone?: components["schemas"]["CustomerPhoneInput"];
            /** Format: uuid */
            courtId: string;
            /** @description Needed only when the court has several sports. */
            sportId?: string;
            /**
             * Format: date-time
             * @description The first week's start. The others start at the same local time, also when the clocks change.
             */
            startsAt: string;
            lengthMinutes: components["schemas"]["CourtBookingLength"];
            /** @description Whether the first week is paid. The others never are. Not paid when left out. */
            paid?: boolean;
            note?: components["schemas"]["BookingNote"];
            paidWith?: components["schemas"]["PaidWith"];
            priceRon?: components["schemas"]["OwnPrice"];
            /**
             * Format: date
             * @description The last day it may be on, from a week to a year after the first one.
             */
            until: string;
            skip?: components["schemas"]["SkippedDays"];
        };
        WeeklyBookings: {
            bookings: components["schemas"]["CourtBooking"][];
        };
        RestoredBookings: {
            /** @description Soonest first. */
            bookings: components["schemas"]["CourtBooking"][];
            /** @description The days of those that stay cancelled, because their court is taken now. */
            taken: string[];
        };
        /** @description As the admin writes it, for example "Ionescu D." or "Club juniori". */
        CustomerName: string;
        /**
         * @description Optional. Typed as people write it: `0700 000 124`, `+40 700 000 124` and `0040700000124` are all saved as
         *     `+40700000124`. Anything that is not a phone number is `400`. An empty text takes the number off.
         */
        CustomerPhoneInput: string;
        /**
         * Format: int32
         * @description Not limited to the venue's `lengthsMinutes`, so a booking keeps working after those change.
         */
        CourtBookingLength: number;
        CourtBookingSearch: {
            text: string;
        };
        CourtBookingsPage: {
            items: components["schemas"]["CourtBooking"][];
            nextCursor: string | null;
        };
        /**
         * @description "Întreținere", "Ploaie" or "Altceva".
         * @enum {string}
         */
        CourtBlockReason: "maintenance" | "rain" | "other";
        /** @description A time nobody can book, set by an admin. */
        CourtBlock: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            courtId: string;
            reason: components["schemas"]["CourtBlockReason"];
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt: string;
            /** Format: int32 */
            lengthMinutes: number;
            /**
             * Format: int32
             * @description Goes up with every change. Send it back when changing the block.
             */
            version: number;
            /**
             * Format: uuid
             * @description The same on every blocked time saved together; `null` for one on its own.
             */
            seriesId: string | null;
        };
        CourtBlockInput: {
            /** Format: uuid */
            courtId: string;
            reason: components["schemas"]["CourtBlockReason"];
            /** Format: date-time */
            startsAt: string;
            lengthMinutes: components["schemas"]["CourtBlockLength"];
        };
        BlockSeriesInput: {
            /**
             * Format: uuid
             * @description Made by the caller. Sending the same one again answers with what it saved.
             */
            seriesId: string;
            courtIds: string[];
            reason: components["schemas"]["CourtBlockReason"];
            /**
             * Format: date-time
             * @description On the first day. The others have the same local times, also when the clocks change.
             */
            startsAt: string;
            lengthMinutes: components["schemas"]["CourtBlockLength"];
            /** @enum {string} */
            every: "day" | "week";
            /**
             * Format: date
             * @description The last day it may be on. The first day itself for one day on several courts; at most 62 days after it
             *     for every day, and 366 for every week.
             */
            until: string;
        };
        /** @description A stretch of the wanted time on one court and day. */
        BlockTime: {
            /** Format: uuid */
            courtId: string;
            /** Format: date */
            day: string;
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt: string;
            /** @description Whether nothing holds the court then, so that it is blocked. */
            free: boolean;
        };
        BlockTimes: {
            /** @description By day, then by court, then by hour. */
            times: components["schemas"]["BlockTime"][];
        };
        SavedBlockSeries: {
            /** @description Soonest first. */
            blocks: components["schemas"]["CourtBlock"][];
            /** @description What was not blocked, because a booking or another block holds the court then. */
            taken: components["schemas"]["BlockTime"][];
        };
        /** @description The `version`, and only what changes. */
        CourtBlockPatch: {
            /** Format: int32 */
            version: number;
            /** Format: uuid */
            courtId?: string;
            reason?: components["schemas"]["CourtBlockReason"];
            /** Format: date-time */
            startsAt?: string;
            lengthMinutes?: components["schemas"]["CourtBlockLength"];
        };
        /**
         * Format: int32
         * @description Up to a whole day, also the one that has 25 hours.
         */
        CourtBlockLength: number;
        /** @description A `Problem` that also says how many bookings are in the way, and which. */
        CourtHasBookingsProblem: {
            /** Format: uri */
            type: string;
            title: string;
            /** Format: int32 */
            status: number;
            detail?: string;
            instance?: string;
            /** Format: int32 */
            bookingCount: number;
            /** @description The first 50, soonest first. */
            bookings: components["schemas"]["CourtBooking"][];
        };
        /** @description A venue as the Courtal team sees it. Never has customers or bookings. */
        TeamVenue: {
            /** Format: uuid */
            id: string;
            slug: components["schemas"]["ManagedVenueSlug"];
            name: string;
            /** @description The same place in Courtal's public list of venues, if it is there. */
            courtalVenueId: string | null;
            admins: components["schemas"]["VenueAdmin"][];
            /** Format: date-time */
            createdAt: string;
        };
        /** @description Signed-in people using Courtal. Counts only. */
        TeamActivity: {
            /**
             * @description People who made a request in the last 5 minutes. Kept in the backend's memory only, so it starts again
             *     from 0 when the backend restarts.
             */
            activeNow: number;
            today: components["schemas"]["ActivityDay"];
            /** @description Different people active today or on the 6 days before. */
            activeLast7Days: number;
            /** @description Different people active today or on the 29 days before. */
            activeLast30Days: number;
            /**
             * @description The finished days of the last 30, oldest first. A day's totals are saved once it is over, so they never
             *     change. Days before counting began are left out, so the list may be shorter than 30.
             */
            days: components["schemas"]["ActivityDay"][];
        };
        /** @description One Europe/Bucharest day. Today's numbers are so far. */
        ActivityDay: {
            /** Format: date */
            day: string;
            /** @description Different people who made a request while signed in that day. */
            activeUsers: number;
            /** @description Accounts created that day. */
            newUsers: number;
        };
        TeamVenuesPage: {
            items: components["schemas"]["TeamVenue"][];
            nextCursor: string | null;
        };
        TeamVenueInput: {
            name: string;
            slug: components["schemas"]["ManagedVenueSlug"];
            /** @description The same place in Courtal's public list of venues. An id that is not in the list is `400`. */
            courtalVenueId?: string;
            admin: components["schemas"]["VenueAdminInput"];
        };
        VenueAdminInput: {
            /** @description Shown in the calendar's menu. Not used when the email already has an account. */
            firstName: string;
            /** Format: email */
            email: string;
            /** @description The language of the email, `ro` when left out. Not used when the email already has an account. */
            language?: components["schemas"]["Language"];
        };
        /** @description Someone who manages a venue, for the Courtal team only. */
        VenueAdmin: {
            /**
             * Format: uuid
             * @description Their link to the venue, not their user id.
             */
            id: string;
            firstName: string;
            /** Format: email */
            email: string;
            /**
             * @description `invited` until they choose a password, also after the invitation expired.
             * @enum {string}
             */
            status: "invited" | "active";
            /**
             * Format: date-time
             * @description `null` once they are `active`.
             */
            invitationExpiresAt: string | null;
        };
        AnonymiseCustomerRequest: {
            /** @description Written like `CustomerPhoneInput`. */
            customerPhone: string;
        };
        CustomersAnonymised: {
            /** Format: int32 */
            bookingCount: number;
        };
    };
    responses: {
        /** @description The signed-in account manages no venue, or no longer does. */
        NotAVenueAdmin: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/not-a-venue-admin",
                 *       "title": "Not a venue admin",
                 *       "status": 403,
                 *       "detail": "This account does not manage a venue."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `venue-not-bookable`: no such venue, or its courts cannot be booked in the app. */
        VenueNotBookable: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/venue-not-bookable",
                 *       "title": "Venue not bookable",
                 *       "status": 404,
                 *       "detail": "This venue cannot be booked in Courtal."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `booking-not-found`: I have no such booking. */
        MyCourtBookingNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/booking-not-found",
                 *       "title": "Booking not found",
                 *       "status": 404,
                 *       "detail": "This booking does not exist."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /**
         * @description Nothing was changed. `type` says why:
         *     - `slot-taken`: someone else has just taken the last free court. Load the times again.
         *     - `price-changed`: the price is no longer the one sent. Load the times again and show the new one.
         *     - `closed`: the venue is not open for all of that time.
         *     - `too-soon`, `too-far-ahead`: outside the venue's rules for how early or late to book.
         *     - `length-not-offered`, `sport-not-offered`, `not-on-the-grid`: not something the venue offers.
         *     - `too-late-to-change`: `changeUntil` has passed. The venue can still move or cancel it.
         *     - `booking-cancelled`: it was cancelled already, so it cannot move.
         *     - `too-many-bookings`: the player already has 10 upcoming bookings at this venue.
         *     - `idempotency-key-reused`: the key was used for a different booking.
         *     - `booked-for-a-game`: the court is booked for a game, so the game's time has to change instead; or another game
         *       is already played on it.
         *     - `app-bookings-off`: the venue takes no bookings in the app any more, so mine cannot move. I can still cancel it.
         */
        CourtBookingRefused: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/slot-taken",
                 *       "title": "Time taken",
                 *       "status": 409,
                 *       "detail": "Someone has just booked this time."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /**
         * @description `type` says why:
         *     - `time-free`: it can be booked now. Load the times again.
         *     - `time-not-offered`: the venue does not offer this time, or it is too close or too far ahead.
         *     - `too-many-alerts`: I already wait for 10 times.
         */
        CourtAlertRefused: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/time-free",
                 *       "title": "Time is free",
                 *       "status": 409,
                 *       "detail": "This time can be booked now."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `member-not-found`: no such member at this venue. */
        CourtMemberNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/member-not-found",
                 *       "title": "Member not found",
                 *       "status": 404,
                 *       "detail": "This member does not exist."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `already-a-member`: someone with this phone number is a member here. Change their dates instead. */
        AlreadyACourtMember: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/already-a-member",
                 *       "title": "Already a member",
                 *       "status": 409,
                 *       "detail": "Someone with this phone number is already a member. Change their dates instead."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description No such court at this venue, or it was taken out. */
        ManagedCourtNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/court-not-found",
                 *       "title": "Court not found",
                 *       "status": 404,
                 *       "detail": "This court does not exist."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `booking-not-found`: no such booking at this venue. `court-not-found`: no such court to move it to. */
        CourtBookingNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `block-not-found`: no such blocked time at this venue. `court-not-found`: no such court to move it to. */
        CourtBlockNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `slot-taken`: the court has a booking or a blocked time then. */
        SlotTaken: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/slot-taken",
                 *       "title": "Time taken",
                 *       "status": 409,
                 *       "detail": "Another booking or a blocked time is on this court then."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /**
         * @description Nothing was saved. `slot-taken`: the court has another booking or a blocked time then. `booking-changed`:
         *     someone changed the booking since this `version`. `booking-cancelled`: it is cancelled.
         */
        CourtBookingConflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /**
         * @description Nothing was saved. `slot-taken`: the court has a booking or another blocked time then. `block-changed`:
         *     someone changed the blocked time since this `version`.
         */
        CourtBlockConflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `venue-not-found` or `admin-not-found`: no such venue, or no such admin at it. */
        VenueAdminNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description No such chat, or the user is not one of its members. */
        ChatNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/chat-not-found",
                 *       "title": "Chat not found",
                 *       "status": 404,
                 *       "detail": "This chat does not exist or you are not in its game."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description No such request, or it is someone else's. */
        MatchRequestNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/match-request-not-found",
                 *       "title": "Request not found",
                 *       "status": 404,
                 *       "detail": "This request does not exist or is not yours."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description The request is cancelled and can no longer be edited. */
        MatchRequestCancelled: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/match-request-cancelled",
                 *       "title": "Request cancelled",
                 *       "status": 409,
                 *       "detail": "This request is cancelled. Send a new one instead."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description No place has this id, or the location is outside Romania. */
        PlaceNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/place-not-found",
                 *       "title": "Place not found",
                 *       "status": 404,
                 *       "detail": "This location is not in a town or commune of Romania."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description No venue has this id. */
        VenueNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/venue-not-found",
                 *       "title": "Venue not found",
                 *       "status": 404,
                 *       "detail": "This venue does not exist."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /**
         * @description The cost split cannot do this now. `type` says why: `game-cancelled`, `price-not-set`, `requests-already-sent`
         *     or `requests-not-sent`.
         */
        PaymentConflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/price-not-set",
                 *       "title": "Price not set",
                 *       "status": 409,
                 *       "detail": "Set the court price before sending payment requests."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description I am not in this game and have no payment request for it. */
        PaymentNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/payment-not-found",
                 *       "title": "No payment request",
                 *       "status": 404,
                 *       "detail": "You have no payment request for this game."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description No such series, or the user is not its organiser. */
        SeriesNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/series-not-found",
                 *       "title": "Series not found",
                 *       "status": 404,
                 *       "detail": "This series does not exist or is not yours."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description No such sport in the reference data. */
        SportNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/sport-not-found",
                 *       "title": "Sport not found",
                 *       "status": 404,
                 *       "detail": "There is no such sport."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description No such item in my feed. */
        FeedItemNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/feed-item-not-found",
                 *       "title": "Feed item not found",
                 *       "status": 404,
                 *       "detail": "This item is not in your feed."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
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
        /**
         * @description The game was changed since it was read (`game-changed`, only with `basedOn`): load it again. Or the change would
         *     push a player out of their spot (`spot-taken`), or the game is cancelled (`game-cancelled`)
         *     or already happened (`game-past`). Its court is booked for the old time (`court-booked`), or cannot be had, with
         *     the types of `CourtBookingRefused`.
         */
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
         * @description Joining is not possible now. `type` says why: `position-full`, `game-full`, `game-cancelled`, `game-past`,
         *     `already-joined`, or `already-member` (a member of the game's group, who signs up with `signUpForGame`).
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
        /** @description `account-suspended`: the team suspended this account. It cannot sign in. */
        AccountSuspended: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/account-suspended",
                 *       "title": "Account suspended",
                 *       "status": 403,
                 *       "detail": "This account is suspended, so you cannot sign in."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `map-limit-reached`: today's map loads are used up. Try again after `Retry-After` seconds. */
        MapLimitReached: {
            headers: {
                /**
                 * @description Seconds until the next day starts in Europe/Bucharest.
                 * @example 3600
                 */
                "Retry-After"?: number;
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/map-limit-reached",
                 *       "title": "Map limit reached",
                 *       "status": 429,
                 *       "detail": "You have used today's map views. Search for a venue instead; the map is back tomorrow."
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
        /** @description No such group, or the user is not one of its members. */
        GroupNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/group-not-found",
                 *       "title": "Group not found",
                 *       "status": 404,
                 *       "detail": "This group does not exist or you are not in it."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description No group has this link's code. */
        GroupInviteNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/group-invite-not-found",
                 *       "title": "Group not found",
                 *       "status": 404,
                 *       "detail": "This link does not lead to a group. Check it with the person who sent it."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description I have no invitation to this group waiting. */
        InvitationNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/invitation-not-found",
                 *       "title": "Invitation not found",
                 *       "status": 404,
                 *       "detail": "You have no invitation to this group."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `not-a-request`: the member is not a waiting request. */
        NotARequest: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/not-a-request",
                 *       "title": "Not a request",
                 *       "status": 409,
                 *       "detail": "This person is not waiting for an answer."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /**
         * @description Joining or inviting is not possible. `type` says why: `already-member` (the person is a member, has asked to
         *     join or is invited already) or `request-declined` (the organiser declined or removed them).
         */
        GroupJoinConflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/already-member",
                 *       "title": "Already in the group",
                 *       "status": 409,
                 *       "detail": "You are already in this group."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /**
         * @description `group-not-found`: no such group, or the user is not one of its members. `member-not-found`: the member is not
         *     in this group.
         */
        GroupMemberNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/member-not-found",
                 *       "title": "Member not found",
                 *       "status": 404,
                 *       "detail": "This person is not in the group."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /**
         * @description `game-not-found`: no such game, or the user is not its organiser. `member-not-found`: the membership is not a
         *     player of this game.
         */
        GameMemberNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/member-not-found",
                 *       "title": "Member not found",
                 *       "status": 404,
                 *       "detail": "This person is not in the game."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `not-a-member`: the game belongs to a group the user is not a member of. */
        NotAMember: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/not-a-member",
                 *       "title": "Not a member",
                 *       "status": 403,
                 *       "detail": "Only the group's members can sign up for this game."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /**
         * @description Sign-up cannot do this now. `type` says why: `not-a-group-game` (the game is not linked to a group),
         *     `sign-up-not-open` (before `opensAt`), `position-full` or `game-full` (moving to playing with no free spot),
         *     `no-free-spot` (a replacement for a position with no free spot left to offer), `not-below-minimum`
         *     ("Play anyway" on a game that did not close below its minimum), `game-cancelled` or `game-past`.
         */
        SignUpConflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/sign-up-not-open",
                 *       "title": "Sign-up not open",
                 *       "status": 409,
                 *       "detail": "Sign-up opens on Monday at 18:00."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `offer-not-found`: no such offer was made to me for this game. */
        SpotOfferNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/offer-not-found",
                 *       "title": "Offer not found",
                 *       "status": 404,
                 *       "detail": "This spot was not offered to you."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /**
         * @description The spot cannot be taken. `type` says why: `offer-taken` (someone took it first, or the organiser filled it),
         *     `offer-expired` (the game has started), or `game-cancelled`.
         */
        SpotOfferConflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/offer-taken",
                 *       "title": "Spot taken",
                 *       "status": 409,
                 *       "detail": "Someone took this spot first."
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
        /** @description The request's signature is missing or does not match. Nothing in it was read. */
        BadSignature: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "https://courtal.app/problems/bad-signature",
                 *       "title": "Bad signature",
                 *       "status": 401,
                 *       "detail": "The signature does not match."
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
        /** @description A sport id from the reference data, for example `padel`. */
        SportId: string;
        ChatId: string;
        GameId: string;
        GroupId: string;
        /** @description A membership in the group (a member, a request or an invitation), not a user id. */
        GroupMemberId: string;
        /**
         * @description The code at the end of the group's link, for example `V6MR` in `courtal.app/j/V6MR`. Case does not matter,
         *     because people type links by hand.
         */
        GroupInviteCode: string;
        MatchRequestId: string;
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
        CourtBookingId: string;
        /** @description A venue that uses the calendar, from the team's list. */
        ManagedVenueId: string;
        /** @description The admin's link to the venue (`VenueAdmin.id`), not a user id. */
        VenueAdminId: string;
        MyCourtBookingId: string;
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
                 *       "firstName": "Andrei",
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
            403: components["responses"]["AccountSuspended"];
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
            403: components["responses"]["AccountSuspended"];
            /**
             * @description `email-not-confirmed`: an account with this email exists, but its email was never confirmed, so Google is
             *     not linked to it.
             */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/email-not-confirmed",
                     *       "title": "Confirm your email first",
                     *       "status": 409,
                     *       "detail": "An account with this email exists, but the email is not confirmed yet. Open the link we sent you, or reset your password, then sign in with Google again."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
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
            403: components["responses"]["AccountSuspended"];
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
    sendEmailConfirmation: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A link is on its way, unless the email is already confirmed. */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            429: components["responses"]["TooManyRequests"];
        };
    };
    confirmEmail: {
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
                 *       "token": "ec_4d7a1f9c2e6b8d0a3c5e7f9b1d3f5a7c"
                 *     }
                 */
                "application/json": components["schemas"]["EmailConfirmationRequest"];
            };
        };
        responses: {
            /** @description The email is confirmed. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: components["responses"]["ValidationError"];
            /**
             * @description - `confirmation-link-used`: this link was already used. The email it confirmed stays confirmed.
             *     - `email-taken`: another account started using the new address after the link was sent. The email stays
             *       the old one.
             */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /**
             * @description `confirmation-link-expired`: the link is older than 1 hour, or is not one we sent. Send a new one with
             *     `POST /api/v1/auth/email-confirmation`.
             */
            410: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/confirmation-link-expired",
                     *       "title": "Link expired",
                     *       "status": 410,
                     *       "detail": "This link has expired. Sign in and send yourself a new one."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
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
    changeMyEmail: {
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
                 *       "email": "andrei.nou@example.com"
                 *     }
                 */
                "application/json": components["schemas"]["ChangeEmailRequest"];
            };
        };
        responses: {
            /** @description A link is on its way to the new address. */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The address is not valid, or is already the account's email. */
            400: {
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
                     *           "field": "email",
                     *           "message": "This is already your email."
                     *         }
                     *       ]
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            401: components["responses"]["Unauthorized"];
            /** @description `email-taken`: another account uses this address. The answer says nothing about that account. */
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
                     *       "detail": "This email is already used. Choose another one."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
        };
    };
    setMyPassword: {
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
                "application/json": components["schemas"]["SetPasswordRequest"];
            };
        };
        responses: {
            200: components["responses"]["SessionOk"];
            /** @description The current password is missing or wrong, or the new one is too short or too easy to guess. */
            400: {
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
                     *           "field": "currentPassword",
                     *           "message": "This is not your current password."
                     *         }
                     *       ]
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            401: components["responses"]["Unauthorized"];
            429: components["responses"]["TooManyRequests"];
        };
    };
    setMyPhoto: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["PhotoForm"];
            };
        };
        responses: {
            /** @description The updated user, with the new photo's address in `avatarUrl`. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Me"];
                };
            };
            /** @description The photo is missing, too large, or not a JPEG or PNG. */
            400: {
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
                     *           "field": "photo",
                     *           "message": "Choose a photo of at most 5 MB."
                     *         }
                     *       ]
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            401: components["responses"]["Unauthorized"];
            429: components["responses"]["TooManyRequests"];
        };
    };
    deleteMyPhoto: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description There is no photo any more. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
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
    getLevelSurvey: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A sport id from the reference data, for example `padel`. */
                sportId: components["parameters"]["SportId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The survey. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LevelSurvey"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["SportNotFound"];
        };
    };
    listMyLevels: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description My levels. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerLevel"][];
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    submitLevelSurvey: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A sport id from the reference data, for example `padel`. */
                sportId: components["parameters"]["SportId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "version": 1,
                 *       "answers": [
                 *         {
                 *           "questionId": "placement",
                 *           "answerId": "intermediate"
                 *         },
                 *         {
                 *           "questionId": "volley",
                 *           "answerId": "3"
                 *         }
                 *       ]
                 *     }
                 */
                "application/json": components["schemas"]["LevelSurveyAnswers"];
            };
        };
        responses: {
            /** @description My level for this sport. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "sportId": "padel",
                     *       "level": 3.4,
                     *       "surveyLevel": 3.4,
                     *       "adjustment": 0,
                     *       "band": {
                     *         "from": 3,
                     *         "name": "Intermediate",
                     *         "description": "You control most situations at a steady pace and start to play with a plan."
                     *       },
                     *       "surveyedAt": "2026-12-14T10:00:00Z",
                     *       "surveyVersion": 1,
                     *       "currentSurveyVersion": 1
                     *     }
                     */
                    "application/json": components["schemas"]["PlayerLevel"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["SportNotFound"];
            /** @description `survey-changed`: the sport's survey is no longer the `version` these answers are for. Load it again. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adjustMyLevel: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A sport id from the reference data, for example `padel`. */
                sportId: components["parameters"]["SportId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "adjustment": 0.3
                 *     }
                 */
                "application/json": components["schemas"]["LevelAdjustment"];
            };
        };
        responses: {
            /** @description My level for this sport. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerLevel"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["SportNotFound"];
            /** @description `survey-not-taken`: there is no survey result for this sport to adjust. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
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
            409: components["responses"]["CourtBookingRefused"];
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
            query?: {
                scope?: "this" | "following";
            };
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
            query?: {
                /**
                 * @description Cancels the game's court too. Left out or `false`, the booking stays mine. After its `changeUntil` the answer
                 *     is `too-late-to-change` and the game is not cancelled either.
                 */
                cancelCourt?: boolean;
                /**
                 * @description Ends the game's series too, so no more games are added (COURTAL-395). Left out or `false`, the series goes
                 *     on with the next game. Ignored for a game that does not repeat.
                 */
                endSeries?: boolean;
            };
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
            409: components["responses"]["CourtBookingRefused"];
        };
    };
    getGameCalendar: {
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
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
            /** @description `time-not-set`: a "Find one later" game whose time is not set yet. */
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
    waitFromInvite: {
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
                "application/json": components["schemas"]["AskToJoinRequest"];
            };
        };
        responses: {
            /** @description My place in the line. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "gameId": "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a",
                     *       "positionId": "def",
                     *       "place": 2
                     *     }
                     */
                    "application/json": components["schemas"]["WaitingPlace"];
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
                /**
                 * @description A city id (see the `places` tag). Games in the city's communes count as in the city. Leave it out for the
                 *     player's own city, which is `cluj` until they set a place.
                 */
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
    waitForSpot: {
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
            /** @description My place in the line. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "gameId": "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a",
                     *       "positionId": "def",
                     *       "place": 2
                     *     }
                     */
                    "application/json": components["schemas"]["WaitingPlace"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
            409: components["responses"]["JoinConflict"];
            429: components["responses"]["TooManyRequests"];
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
            /** @description `nothing-to-cancel`, `organiser-cannot-leave`, `game-cancelled` or `game-past`. */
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
    confirmMySpot: {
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
            /** @description The game sheet after confirming. */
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
            /** @description `nothing-to-cancel` (I have no spot in this game), `game-cancelled` or `game-past`. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getSeries: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                seriesId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The series. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Series"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["SeriesNotFound"];
        };
    };
    updateSeries: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                seriesId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "status": "paused",
                 *       "endsOn": null
                 *     }
                 */
                "application/json": components["schemas"]["SeriesUpdate"];
            };
        };
        responses: {
            /** @description The series after the change. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Series"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["SeriesNotFound"];
            /** @description `series-ended`: an ended series cannot be changed. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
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
                     *       "avatarUrl": "/api/v1/players/5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4/photo?v=8f14e45f",
                     *       "sportId": "football",
                     *       "levelId": "adv",
                     *       "gamesPlayed": 40,
                     *       "preferredPositionId": "def",
                     *       "blockedByMe": false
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
    getPlayerPhoto: {
        parameters: {
            query?: {
                /** @description Which photo, as it stands in the `avatarUrl`. An older one is `404`. */
                v?: string;
            };
            header?: never;
            path: {
                userId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The photo. */
            200: {
                headers: {
                    /** @description Always `private`, so no shared cache keeps it. */
                    "Cache-Control"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "image/jpeg": string;
                };
            };
            401: components["responses"]["Unauthorized"];
            /**
             * @description `photo-not-found`: no such player, no photo, an older one, or one I may not see. The answer is the same
             *     for all of them.
             */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/photo-not-found",
                     *       "title": "Photo not found",
                     *       "status": 404,
                     *       "detail": "There is no photo here."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listNotifications: {
        parameters: {
            query?: {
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
            /** @description A page of notifications. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NotificationsPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    markNotificationsRead: {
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
                 *       "ids": [
                 *         "4e5f6a7b-8c9d-4e0f-a1b2-c3d4e5f6a7b8"
                 *       ]
                 *     }
                 */
                "application/json": components["schemas"]["MarkNotificationsReadRequest"];
            };
        };
        responses: {
            /** @description Done. */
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
    getNotificationSettings: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description My settings. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NotificationSettings"];
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    updateNotificationSettings: {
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
                 *       "items": [
                 *         {
                 *           "type": "chat_message",
                 *           "email": false,
                 *           "push": false
                 *         }
                 *       ]
                 *     }
                 */
                "application/json": components["schemas"]["NotificationSettingsUpdate"];
            };
        };
        responses: {
            /** @description My settings after the change. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NotificationSettings"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    addPushSubscription: {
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
                 *       "endpoint": "https://fcm.googleapis.com/fcm/send/dpH5lCsTSSM:APA91bHqjZxM0VImWWqDRN7U0a3AycjUf4O-byuxb_wJsKRaKvV_iKw56s16ekq6FUqoCF7k2nqWj1vvbqJWiMvH9N7krCPj4IQi3sQZqF0eEe8lU3b5HAjhcmkR2Rr2uS6P2AOENzGq",
                 *       "keys": {
                 *         "p256dh": "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
                 *         "auth": "tBHItJI5svbpez7KI4CCXg"
                 *       }
                 *     }
                 */
                "application/json": components["schemas"]["PushSubscriptionInput"];
            };
        };
        responses: {
            /** @description This browser now receives my push notifications. */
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
    removePushSubscription: {
        parameters: {
            query: {
                /** @description The subscription's endpoint, URL-encoded. */
                endpoint: string;
            };
            header?: never;
            path?: never;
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
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    listChats: {
        parameters: {
            query?: {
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
            /** @description A page of chats. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ChatsPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    getChat: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                chatId: components["parameters"]["ChatId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The chat. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Chat"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["ChatNotFound"];
        };
    };
    getGameChat: {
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
            /** @description The chat. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Chat"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["ChatNotFound"];
        };
    };
    listChatMessages: {
        parameters: {
            query?: {
                /** @description The `nextCursor` from the previous page. Leave it out for the first page. Opaque; never build one. */
                cursor?: components["parameters"]["Cursor"];
                /** @description How many items to return. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path: {
                chatId: components["parameters"]["ChatId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of messages. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ChatMessagesPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["ChatNotFound"];
        };
    };
    sendChatMessage: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                chatId: components["parameters"]["ChatId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "text": "Eu aduc mingea."
                 *     }
                 */
                "application/json": components["schemas"]["SendChatMessageRequest"];
            };
        };
        responses: {
            /** @description Sent. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "id": "6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d",
                     *       "chatId": "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e",
                     *       "kind": "text",
                     *       "systemKey": null,
                     *       "sender": {
                     *         "userId": "7d8e9f0a-1b2c-4d3e-8f4a-5b6c7d8e9f0a",
                     *         "firstName": "Vlad",
                     *         "initial": "V",
                     *         "avatarUrl": null
                     *       },
                     *       "text": "Eu aduc mingea.",
                     *       "sentAt": "2026-12-10T15:02:00Z"
                     *     }
                     */
                    "application/json": components["schemas"]["ChatMessage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["ChatNotFound"];
            /** @description The chat is read-only. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/chat-closed",
                     *       "title": "Chat closed",
                     *       "status": 409,
                     *       "detail": "This chat has closed. You can still read it."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
        };
    };
    markChatRead: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                chatId: components["parameters"]["ChatId"];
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
            404: components["responses"]["ChatNotFound"];
        };
    };
    listMatchRequests: {
        parameters: {
            query?: {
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
            /** @description A page of requests. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchRequestsPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    createMatchRequest: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MatchRequestInput"];
            };
        };
        responses: {
            /** @description The same request is already open. This is it. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchRequest"];
                };
            };
            /** @description Sent. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchRequest"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            429: components["responses"]["TooManyRequests"];
        };
    };
    getMatchRequest: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                requestId: components["parameters"]["MatchRequestId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The request. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchRequest"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["MatchRequestNotFound"];
        };
    };
    updateMatchRequest: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                requestId: components["parameters"]["MatchRequestId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MatchRequestInput"];
            };
        };
        responses: {
            /** @description Saved. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchRequest"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["MatchRequestNotFound"];
            409: components["responses"]["MatchRequestCancelled"];
        };
    };
    cancelMatchRequest: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                requestId: components["parameters"]["MatchRequestId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Cancelled. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchRequest"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["MatchRequestNotFound"];
        };
    };
    listMatches: {
        parameters: {
            query?: {
                /** @description The `nextCursor` from the previous page. Leave it out for the first page. Opaque; never build one. */
                cursor?: components["parameters"]["Cursor"];
                /** @description How many items to return. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path: {
                requestId: components["parameters"]["MatchRequestId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of matches. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchesPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["MatchRequestNotFound"];
        };
    };
    countMapLoad: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Go ahead and load the map. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "limit": 70,
                     *       "remaining": 69,
                     *       "resetsAt": "2026-12-14T22:00:00Z"
                     *     }
                     */
                    "application/json": components["schemas"]["MapLoadAllowance"];
                };
            };
            401: components["responses"]["Unauthorized"];
            429: components["responses"]["MapLimitReached"];
        };
    };
    searchPlaces: {
        parameters: {
            query: {
                /** @description Part of the name, at least 2 characters. */
                q: string;
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The matching places, best first. Empty when nothing matches. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlacesList"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    locatePlace: {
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
                 *       "lat": 46.738791,
                 *       "lng": 23.500972
                 *     }
                 */
                "application/json": components["schemas"]["Point"];
            };
        };
        responses: {
            /** @description The place the location is in. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Place"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["PlaceNotFound"];
        };
    };
    getPlace: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                placeId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The place. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Place"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["PlaceNotFound"];
        };
    };
    setMyPlace: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetMyPlaceRequest"];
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
            404: components["responses"]["PlaceNotFound"];
        };
    };
    listVenuePins: {
        parameters: {
            query: {
                /** @description The southern edge, in degrees of latitude. */
                south: number;
                /** @description The western edge, in degrees of longitude. */
                west: number;
                /** @description The northern edge. Larger than `south`. */
                north: number;
                /** @description The eastern edge. Larger than `west`. */
                east: number;
                /**
                 * @description Only venues that host this sport. Leave it out, or send `all`, for every venue. As in `listVenues`, a venue
                 *     with an empty `sportIds` is shown only with `all`.
                 */
                sportId?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The pins in the area. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VenuePins"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    listVenues: {
        parameters: {
            query?: {
                /** @description A city id (see the `places` tag), or `all` for the whole country. Leave it out for the player's city. */
                cityId?: string;
                /** @description Only venues that host this sport. Leave it out, or send `all`, for every sport. */
                sportId?: string;
                /** @description Part of the name or short name. Blank is the same as leaving it out. */
                q?: string;
                sort?: components["schemas"]["VenueSort"];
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
            /** @description A page of venues. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VenuesList"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    getVenue: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                venueId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The venue. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VenueDetail"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["VenueNotFound"];
        };
    };
    getCourtTimes: {
        parameters: {
            query: {
                /** @description In Europe/Bucharest, from today to `rules.maxDaysAhead` days ahead. Any other day has no times. */
                day: string;
                sportId: string;
                /** @description One of `rules.lengthsMinutes`. */
                lengthMinutes: number;
                /**
                 * @description My booking that I want to move: the times are then the ones it can move to. Its own time counts as free,
                 *     and its own court comes first. `booking-not-found` when it is not mine or not at this venue.
                 */
                moving?: string;
            };
            header?: never;
            path: {
                venueId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The day's times. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourtTimes"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["VenueNotBookable"];
        };
    };
    getMyCourtBookings: {
        parameters: {
            query: {
                when: "upcoming" | "past";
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
            /** @description A page of bookings. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyCourtBookingsPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    bookCourt: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MyCourtBookingInput"];
            };
        };
        responses: {
            /** @description The booking. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyCourtBooking"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["VenueNotBookable"];
            409: components["responses"]["CourtBookingRefused"];
        };
    };
    getMyCourtBooking: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["MyCourtBookingId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The booking. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyCourtBooking"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["MyCourtBookingNotFound"];
        };
    };
    getMyCourtBookingCalendar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["MyCourtBookingId"];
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
                     *     UID:7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f@courtal.app
                     *     DTSTART;TZID=Europe/Bucharest:20261229T190000
                     *     DTEND;TZID=Europe/Bucharest:20261229T203000
                     *     SUMMARY:Clubul de Tenis Enjoy\, Teren 2
                     *     LOCATION:Clubul de Tenis Enjoy
                     *     END:VEVENT
                     *     END:VCALENDAR
                     */
                    "text/calendar": string;
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["MyCourtBookingNotFound"];
        };
    };
    moveMyCourtBooking: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["MyCourtBookingId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "startsAt": "2026-12-30T17:00:00Z",
                 *       "lengthMinutes": 60,
                 *       "priceRon": 150
                 *     }
                 */
                "application/json": components["schemas"]["MyCourtBookingMove"];
            };
        };
        responses: {
            /** @description The moved booking. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyCourtBooking"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["MyCourtBookingNotFound"];
            409: components["responses"]["CourtBookingRefused"];
        };
    };
    cancelMyCourtBooking: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["MyCourtBookingId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The cancelled booking. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyCourtBooking"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["MyCourtBookingNotFound"];
            409: components["responses"]["CourtBookingRefused"];
        };
    };
    getMyPlansAt: {
        parameters: {
            query: {
                /** @description In Europe/Bucharest. */
                day: string;
                startTime: string;
                lengthMinutes: number;
                /** @description The game being changed or looked at, left out with its court. */
                exceptGameId?: string;
                /** @description The booking being moved, left out with its game. */
                exceptBookingId?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Empty when I am free. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyPlan"][];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    getMyCourtAlerts: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description My open alerts. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourtAlert"][];
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    askForCourt: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CourtAlertInput"];
            };
        };
        responses: {
            /** @description The alert. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourtAlert"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["VenueNotBookable"];
            409: components["responses"]["CourtAlertRefused"];
        };
    };
    deleteMyCourtAlert: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                alertId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description I am not told about it any more. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    getMyWhatsApp: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The link's state. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "linkedAt": "2026-12-27T10:00:00Z",
                     *       "available": true,
                     *       "reminders": true
                     *     }
                     */
                    "application/json": components["schemas"]["MyWhatsApp"];
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    unlinkMyWhatsApp: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Nothing is linked. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    setWhatsAppReminders: {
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
                 *       "enabled": false
                 *     }
                 */
                "application/json": components["schemas"]["WhatsAppReminders"];
            };
        };
        responses: {
            /** @description Saved. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            /** @description `whatsapp-not-linked`: no number is linked. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/whatsapp-not-linked",
                     *       "title": "WhatsApp not linked",
                     *       "status": 409,
                     *       "detail": "No WhatsApp number is linked to this account."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    startWhatsAppLink: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The link to open. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "url": "https://wa.me/40700000000?text=Conectare%20K7M2Q9XD",
                     *       "expiresAt": "2026-12-27T10:15:00Z"
                     *     }
                     */
                    "application/json": components["schemas"]["WhatsAppLink"];
                };
            };
            401: components["responses"]["Unauthorized"];
            /** @description `whatsapp-unavailable`: this server has no WhatsApp number. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/whatsapp-unavailable",
                     *       "title": "WhatsApp unavailable",
                     *       "status": 503,
                     *       "detail": "WhatsApp is not available right now."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getVoiceAssistant: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description What is left for me now. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VoiceAssistant"];
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    startVoiceConversation: {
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
                 *       "sdp": "v=0\r\no=- 4611731400430051336 2 IN IP4 127.0.0.1\r\ns=-\r\n"
                 *     }
                 */
                "application/json": components["schemas"]["VoiceOffer"];
            };
        };
        responses: {
            /** @description Started. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "id": "5b0c6b1e-3f64-4c39-9d3e-0f1f8f2f7a10",
                     *       "sdp": "v=0\r\no=- 7012831243212 2 IN IP4 127.0.0.1\r\ns=-\r\n",
                     *       "secondsLeft": 142
                     *     }
                     */
                    "application/json": components["schemas"]["VoiceAnswer"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            /** @description `voice-limit-reached`: nothing is left for now; `getVoiceAssistant` says why and until when. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/voice-limit-reached",
                     *       "title": "Voice limit reached",
                     *       "status": 429,
                     *       "detail": "You have used your time with the assistant for now."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description `voice-unavailable`: the assistant is off for this account, or OpenAI does not answer. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/voice-unavailable",
                     *       "title": "Voice unavailable",
                     *       "status": 503,
                     *       "detail": "The assistant is not available right now."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getVoiceConversation: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                conversationId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The conversation. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "id": "5b0c6b1e-3f64-4c39-9d3e-0f1f8f2f7a10",
                     *       "endedAt": "2026-12-27T17:02:11Z",
                     *       "endedBecause": "time"
                     *     }
                     */
                    "application/json": components["schemas"]["VoiceConversation"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
        };
    };
    endVoiceConversation: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                conversationId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Ended. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
        };
    };
    typeToVoiceConversation: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                conversationId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "text": "Vreau un teren de tenis mâine la 19"
                 *     }
                 */
                "application/json": components["schemas"]["VoiceMessage"];
            };
        };
        responses: {
            /** @description Done; the assistant answers in the conversation. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
            /** @description `nothing-asked`: no question waits for an answer; `conversation-ended`: it is over. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/conversation-ended",
                     *       "title": "Conversation ended",
                     *       "status": 409,
                     *       "detail": "This conversation is over."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    answerVoiceConversation: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                conversationId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "agreed": true
                 *     }
                 */
                "application/json": components["schemas"]["VoiceReply"];
            };
        };
        responses: {
            /** @description Done; the assistant answers in the conversation. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
            /** @description `nothing-asked`: no question waits for an answer; `conversation-ended`: it is over. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/nothing-asked",
                     *       "title": "Nothing asked",
                     *       "status": 409,
                     *       "detail": "No question waits for an answer."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getMyStats: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description My numbers. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyStats"];
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    listMyBadges: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description My badges. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BadgesList"];
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    listMyHistory: {
        parameters: {
            query?: {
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
            /** @description A page of past games. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HistoryPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    listBugReports: {
        parameters: {
            query?: {
                /** @description Only reports of this severity. */
                severity?: components["schemas"]["BugSeverity"];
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
            /** @description A page of reports. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BugReportsPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    sendBugReport: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["BugReportForm"];
            };
        };
        responses: {
            /** @description Sent. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "id": "0a2c4e6a-8c0e-4a2c-8e4a-6c8e0a2c4e6a",
                     *       "createdAt": "2026-12-10T09:15:00Z"
                     *     }
                     */
                    "application/json": components["schemas"]["BugReportReceipt"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            429: components["responses"]["TooManyRequests"];
        };
    };
    getBugReportScreenshot: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                reportId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The image as it was sent. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "image/png": string;
                    "image/jpeg": string;
                    "image/webp": string;
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    sendReport: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReportInput"];
            };
        };
        responses: {
            /** @description Sent to the team. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "id": "2e4a6c8e-0a2c-4e6a-8c0e-2a4c6e8a0c2e",
                     *       "createdAt": "2026-12-10T21:05:00Z"
                     *     }
                     */
                    "application/json": components["schemas"]["ReportReceipt"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            /**
             * @description `player-not-found`: no such player. `message-not-found`: no such message, or not in a chat I am a member of.
             *     `game-not-found`: no such game, one I cannot see, or one without notes.
             */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/message-not-found",
                     *       "title": "Message not found",
                     *       "status": 404,
                     *       "detail": "This message is not in any of your chats."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            429: components["responses"]["TooManyRequests"];
        };
    };
    listMyBlocks: {
        parameters: {
            query?: {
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
            /** @description A page of blocked players. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "items": [
                     *         {
                     *           "userId": "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4",
                     *           "firstName": "Cristi",
                     *           "initial": "C",
                     *           "blockedAt": "2026-12-10T21:06:00Z"
                     *         }
                     *       ],
                     *       "nextCursor": null
                     *     }
                     */
                    "application/json": components["schemas"]["BlockedPlayersPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    blockPlayer: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                userId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Blocked. */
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
                     *       "blockedAt": "2026-12-10T21:06:00Z"
                     *     }
                     */
                    "application/json": components["schemas"]["BlockedPlayer"];
                };
            };
            /** @description `validation`: I tried to block myself. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            401: components["responses"]["Unauthorized"];
            /** @description `player-not-found`: no such player. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/player-not-found",
                     *       "title": "Player not found",
                     *       "status": 404,
                     *       "detail": "This player does not exist."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    unblockPlayer: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                userId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Unblocked. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    suspendPlayer: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                userId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "note": "Two reports of insults in chat, checked by the team."
                 *     }
                 */
                "application/json": components["schemas"]["SuspendInput"];
            };
        };
        responses: {
            /** @description Suspended. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "userId": "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4",
                     *       "suspendedAt": "2026-12-11T08:30:00Z",
                     *       "gamesCancelled": 1
                     *     }
                     */
                    "application/json": components["schemas"]["Suspension"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            /** @description `player-not-found`: no such player. */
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
    reinstatePlayer: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                userId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The account works again. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            /** @description `player-not-found`: no such player. */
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
    getCostSplit: {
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
            /** @description The cost split. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CostSplit"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
        };
    };
    setCostSplit: {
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
                 *       "priceRon": 200,
                 *       "method": "revolut",
                 *       "paymentDetails": "https://revolut.me/andreipop"
                 *     }
                 */
                "application/json": components["schemas"]["CostSplitInput"];
            };
        };
        responses: {
            /** @description The cost split. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CostSplit"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
            409: components["responses"]["PaymentConflict"];
        };
    };
    setPlayerPaid: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
                membershipId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "paid": true
                 *     }
                 */
                "application/json": components["schemas"]["SetPaidRequest"];
            };
        };
        responses: {
            /** @description The cost split. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CostSplit"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
            409: components["responses"]["PaymentConflict"];
        };
    };
    setLateLeaverInSplit: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
                membershipId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "inSplit": true
                 *     }
                 */
                "application/json": components["schemas"]["SetInSplitRequest"];
            };
        };
        responses: {
            /** @description The cost split, with the new share. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CostSplit"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            /**
             * @description `game-not-found`: no such game, or it is not mine. `member-not-found`: nobody on the cost split list has
             *     this membership.
             */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/member-not-found",
                     *       "title": "Player not found",
                     *       "status": 404,
                     *       "detail": "This person is not in this game."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /**
             * @description `not-a-late-leaver`: the player has a spot, so they are always in the split. `game-cancelled`: there is
             *     nothing to split.
             */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/not-a-late-leaver",
                     *       "title": "Not a late leaver",
                     *       "status": 409,
                     *       "detail": "This player has a spot in the game, so they are always in the split."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    sendPaymentRequests: {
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
            /** @description The cost split. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CostSplit"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
            409: components["responses"]["PaymentConflict"];
        };
    };
    sendPaymentReminder: {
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
            /** @description The cost split. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CostSplit"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
            409: components["responses"]["PaymentConflict"];
        };
    };
    getMyPayment: {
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
            /** @description My request. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "gameId": "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c",
                     *       "title": "Football 6v6",
                     *       "organiserFirstName": "Andrei",
                     *       "amountRon": 29,
                     *       "method": "revolut",
                     *       "paymentDetails": "https://revolut.me/andreipop",
                     *       "paid": false,
                     *       "requestedAt": "2026-12-10T21:00:00Z"
                     *     }
                     */
                    "application/json": components["schemas"]["MyPayment"];
                };
            };
            /** @description I am in the game and have no request. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["PaymentNotFound"];
        };
    };
    listFeed: {
        parameters: {
            query?: {
                /** @description A sport id, or `all`. */
                sportId?: string;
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
            /** @description A page of the feed. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "items": [
                     *         {
                     *           "id": "3f1c9a2e-5b7d-4e8f-a1c3-5e7f9b1d3a5c",
                     *           "kind": "achievement",
                     *           "at": "2026-12-13T20:40:00Z",
                     *           "sportId": "tennis",
                     *           "person": {
                     *             "userId": "7a9c1e3f-5b7d-4f9a-b1c3-d5e7f9a1b3c5",
                     *             "firstName": "Mara",
                     *             "initial": "M",
                     *             "isMe": false
                     *           },
                     *           "badge": {
                     *             "id": "full_squad",
                     *             "title": "Full squad",
                     *             "iconPath": "M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5"
                     *           },
                     *           "title": "Mara earned Full squad",
                     *           "subtitle": "Tennis doubles at Clujana",
                     *           "cheers": 12,
                     *           "cheeredByMe": false
                     *         }
                     *       ],
                     *       "nextCursor": null
                     *     }
                     */
                    "application/json": components["schemas"]["FeedPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    listFeedGames: {
        parameters: {
            query?: {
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
            /** @description A page of matching open games. */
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
    cheerFeedItem: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                itemId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The item, with the new count. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FeedItem"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["FeedItemNotFound"];
        };
    };
    uncheerFeedItem: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                itemId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The item, with the new count. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FeedItem"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["FeedItemNotFound"];
        };
    };
    createGroup: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GroupInput"];
            };
        };
        responses: {
            /** @description The group, as its organiser sees it. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Group"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
        };
    };
    listMyGroups: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description My groups. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupSummary"][];
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    getGroup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The group. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Group"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GroupNotFound"];
        };
    };
    deleteGroup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Deleted. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["GroupNotFound"];
        };
    };
    updateGroup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "name": "Volei miercuri seara",
                 *       "linkJoin": "instant"
                 *     }
                 */
                "application/json": components["schemas"]["GroupUpdate"];
            };
        };
        responses: {
            /** @description The group after the change. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Group"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["GroupNotFound"];
        };
    };
    listGroupMembers: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The members. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupMembers"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GroupNotFound"];
        };
    };
    removeGroupMember: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
                /** @description A membership in the group (a member, a request or an invitation), not a user id. */
                memberId: components["parameters"]["GroupMemberId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Removed. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["GroupMemberNotFound"];
            /** @description `organiser-cannot-leave`: the organiser cannot remove themselves; they delete the group instead. */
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
                     *       "detail": "Delete the group instead."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    acceptGroupJoinRequest: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
                /** @description A membership in the group (a member, a request or an invitation), not a user id. */
                memberId: components["parameters"]["GroupMemberId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The members after the change, with the requests list. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupMembers"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["GroupMemberNotFound"];
            409: components["responses"]["NotARequest"];
        };
    };
    declineGroupJoinRequest: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
                /** @description A membership in the group (a member, a request or an invitation), not a user id. */
                memberId: components["parameters"]["GroupMemberId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The members after the change, with the requests list. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupMembers"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["GroupMemberNotFound"];
            409: components["responses"]["NotARequest"];
        };
    };
    setGroupSubgroups: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "members": [
                 *         {
                 *           "memberId": "0e1f2a3b-4c5d-4e6f-8a7b-9c0d1e2f3a4b",
                 *           "subgroup": "a"
                 *         },
                 *         {
                 *           "memberId": "1f2a3b4c-5d6e-4f7a-9b8c-0d1e2f3a4b5c",
                 *           "subgroup": "b"
                 *         }
                 *       ]
                 *     }
                 */
                "application/json": components["schemas"]["SetSubgroupsRequest"];
            };
        };
        responses: {
            /** @description The members, with their subgroups. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupMembers"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["GroupNotFound"];
        };
    };
    leaveGroup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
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
            404: components["responses"]["GroupNotFound"];
            /** @description `organiser-cannot-leave`, or `nothing-to-cancel` when I am not a member and have not asked. */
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
                     *       "detail": "Delete the group instead."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    inviteToGroup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "userId": "6c1d2e3f-4a5b-4c6d-9e7f-8091a2b3c4d5"
                 *     }
                 */
                "application/json": components["schemas"]["GroupInvitationRequest"];
            };
        };
        responses: {
            /** @description The invitation is sent. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["GroupNotFound"];
            409: components["responses"]["GroupJoinConflict"];
        };
    };
    acceptGroupInvitation: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The group, as a member sees it. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Group"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["InvitationNotFound"];
        };
    };
    declineGroupInvitation: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Declined. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["InvitationNotFound"];
        };
    };
    getGroupInvite: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /**
                 * @description The code at the end of the group's link, for example `V6MR` in `courtal.app/j/V6MR`. Case does not matter,
                 *     because people type links by hand.
                 */
                code: components["parameters"]["GroupInviteCode"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The group link's page. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicGroupInvite"];
                };
            };
            404: components["responses"]["GroupInviteNotFound"];
        };
    };
    joinGroupFromInvite: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /**
                 * @description The code at the end of the group's link, for example `V6MR` in `courtal.app/j/V6MR`. Case does not matter,
                 *     because people type links by hand.
                 */
                code: components["parameters"]["GroupInviteCode"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description In, or asked. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "groupId": "4a6c8e0a-2c4e-4a6c-8e0a-2c4e6a8c0e2a",
                     *       "status": "requested"
                     *     }
                     */
                    "application/json": components["schemas"]["GroupJoinResult"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GroupInviteNotFound"];
            409: components["responses"]["GroupJoinConflict"];
            429: components["responses"]["TooManyRequests"];
        };
    };
    getGroupUnpaid: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                groupId: components["parameters"]["GroupId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The unpaid games, per member. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupUnpaid"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["GroupNotFound"];
        };
    };
    signUpForGame: {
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
                 *       "positionId": null
                 *     }
                 */
                "application/json": components["schemas"]["GameSignUpRequest"];
            };
        };
        responses: {
            /** @description The game sheet after signing up. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GameDetail"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAMember"];
            404: components["responses"]["GameNotFound"];
            409: components["responses"]["SignUpConflict"];
        };
    };
    playAnyway: {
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
            /** @description The game sheet after answering, with `signUp.belowMinimum` `playing`. */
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
            409: components["responses"]["SignUpConflict"];
        };
    };
    declineThisWeek: {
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
            /** @description The game sheet after answering. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GameDetail"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAMember"];
            404: components["responses"]["GameNotFound"];
            409: components["responses"]["SignUpConflict"];
        };
    };
    getSignUpList: {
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
            /** @description The list. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignUpList"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
            409: components["responses"]["SignUpConflict"];
        };
    };
    moveSignUp: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
                membershipId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "to": "playing"
                 *     }
                 */
                "application/json": components["schemas"]["MoveSignUpRequest"];
            };
        };
        responses: {
            /** @description The list after the move. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignUpList"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameMemberNotFound"];
            409: components["responses"]["SignUpConflict"];
        };
    };
    startReplacement: {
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
                "application/json": components["schemas"]["StartReplacementRequest"];
            };
        };
        responses: {
            /** @description The list, with the replacement running. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignUpList"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameNotFound"];
            409: components["responses"]["SignUpConflict"];
        };
    };
    listMySpotOffers: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description My open offers. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SpotOffer"][];
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    takeSpotOffer: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
                offerId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The game sheet, with my spot. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GameDetail"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["SpotOfferNotFound"];
            409: components["responses"]["SpotOfferConflict"];
        };
    };
    setAttendance: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                gameId: components["parameters"]["GameId"];
                membershipId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "attendance": "no_show"
                 *     }
                 */
                "application/json": components["schemas"]["SetAttendanceRequest"];
            };
        };
        responses: {
            /** @description The cost split, with the attendance. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CostSplit"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["GameMemberNotFound"];
            /** @description `attendance-not-open`: before the game starts, or more than 30 days after it. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/attendance-not-open",
                     *       "title": "Attendance not open",
                     *       "status": 409,
                     *       "detail": "You can mark who came from the start of the game until 30 days after it."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    verifyWhatsAppWebhook: {
        parameters: {
            query: {
                /** @example subscribe */
                "hub.mode": string;
                "hub.verify_token": string;
                /** @example 1158201444 */
                "hub.challenge": string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The challenge, unchanged. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /** @example 1158201444 */
                    "text/plain": string;
                };
            };
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    receiveWhatsAppWebhook: {
        parameters: {
            query?: never;
            header: {
                "X-Hub-Signature-256": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "object": "whatsapp_business_account",
                 *       "entry": [
                 *         {
                 *           "id": "102290129340398",
                 *           "changes": [
                 *             {
                 *               "field": "messages",
                 *               "value": {
                 *                 "messaging_product": "whatsapp",
                 *                 "metadata": {
                 *                   "display_phone_number": "15551967102",
                 *                   "phone_number_id": "1553182047874589"
                 *                 },
                 *                 "contacts": [
                 *                   {
                 *                     "profile": {
                 *                       "name": "Andrei"
                 *                     },
                 *                     "wa_id": "40700000001"
                 *                   }
                 *                 ],
                 *                 "messages": [
                 *                   {
                 *                     "from": "40700000001",
                 *                     "id": "wamid.HBgLNDA3MDAwMDAwMDEVAgASGBQzQTlCNkU3RTA1QjQyQjZGNkM3MgA=",
                 *                     "timestamp": "1765879200",
                 *                     "type": "text",
                 *                     "text": {
                 *                       "body": "Rezervare demo"
                 *                     }
                 *                   }
                 *                 ]
                 *               }
                 *             }
                 *           ]
                 *         }
                 *       ]
                 *     }
                 */
                "application/json": {
                    [key: string]: unknown;
                };
            };
        };
        responses: {
            /** @description Received. What it holds is handled in the background. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["BadSignature"];
            404: components["responses"]["NotFound"];
        };
    };
    getMyManagedVenue: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The venue. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ManagedVenue"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
        };
    };
    getSchedule: {
        parameters: {
            query: {
                /** @description The first day. */
                from: string;
                /** @description The last day, included. The same as `from` for one day, and at most 6 days after it. */
                to: string;
                /** @description Only this court. Leave it out for all of them. */
                courtId?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description What is on the courts. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Schedule"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["ManagedCourtNotFound"];
        };
    };
    createCourtBooking: {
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
                 *       "customerName": "Ionescu D.",
                 *       "customerPhone": "0700 000 124",
                 *       "courtId": "6f1e2d3c-2222-4a2b-8c9d-0e1f2a3b4c5d",
                 *       "startsAt": "2026-12-18T17:00:00Z",
                 *       "lengthMinutes": 90,
                 *       "paid": false
                 *     }
                 */
                "application/json": components["schemas"]["CourtBookingInput"];
            };
        };
        responses: {
            /** @description The booking. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourtBooking"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["ManagedCourtNotFound"];
            409: components["responses"]["SlotTaken"];
        };
    };
    checkBookingWeeks: {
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
                 *       "courtId": "6f1e2d3c-2222-4a2b-8c9d-0e1f2a3b4c5d",
                 *       "startsAt": "2026-12-18T17:00:00Z",
                 *       "lengthMinutes": 90,
                 *       "until": "2027-01-08"
                 *     }
                 */
                "application/json": components["schemas"]["BookingWeeksCheck"];
            };
        };
        responses: {
            /** @description The weeks, soonest first. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "weeks": [
                     *         {
                     *           "day": "2026-12-18",
                     *           "startsAt": "2026-12-18T17:00:00Z",
                     *           "free": true,
                     *           "open": true,
                     *           "collectedRon": 0
                     *         },
                     *         {
                     *           "day": "2026-12-25",
                     *           "startsAt": "2026-12-25T17:00:00Z",
                     *           "free": false,
                     *           "open": true,
                     *           "collectedRon": 0
                     *         },
                     *         {
                     *           "day": "2027-01-01",
                     *           "startsAt": "2027-01-01T17:00:00Z",
                     *           "free": true,
                     *           "open": true,
                     *           "collectedRon": 0
                     *         },
                     *         {
                     *           "day": "2027-01-08",
                     *           "startsAt": "2027-01-08T17:00:00Z",
                     *           "free": true,
                     *           "open": true,
                     *           "collectedRon": 0
                     *         }
                     *       ]
                     *     }
                     */
                    "application/json": components["schemas"]["BookingWeeks"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["CourtBookingNotFound"];
        };
    };
    createWeeklyBookings: {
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
                 *       "seriesId": "0b9c8d7e-6f5a-4b3c-9d2e-1f0a9b8c7d6e",
                 *       "customerName": "Club juniori",
                 *       "courtId": "6f1e2d3c-2222-4a2b-8c9d-0e1f2a3b4c5d",
                 *       "startsAt": "2026-12-18T17:00:00Z",
                 *       "lengthMinutes": 90,
                 *       "until": "2027-01-08",
                 *       "skip": [
                 *         "2026-12-25"
                 *       ]
                 *     }
                 */
                "application/json": components["schemas"]["WeeklyBookingsInput"];
            };
        };
        responses: {
            /** @description The bookings, soonest first. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "bookings": [
                     *         {
                     *           "id": "3a7d1c9e-5b2f-4e6a-8d0c-9f1b2a3c4d04",
                     *           "courtId": "6f1e2d3c-2222-4a2b-8c9d-0e1f2a3b4c5d",
                     *           "courtName": "Teren 2",
                     *           "sportId": "tennis",
                     *           "startsAt": "2026-12-18T17:00:00Z",
                     *           "endsAt": "2026-12-18T18:30:00Z",
                     *           "lengthMinutes": 90,
                     *           "customerName": "Club juniori",
                     *           "customerPhone": null,
                     *           "priceRon": 180,
                     *           "member": false,
                     *           "paid": false,
                     *           "noShow": false,
                     *           "status": "confirmed",
                     *           "source": "manual",
                     *           "version": 1,
                     *           "seriesId": "0b9c8d7e-6f5a-4b3c-9d2e-1f0a9b8c7d6e",
                     *           "note": null,
                     *           "addedAt": "2026-12-14T08:12:00Z",
                     *           "addedBy": "Ana",
                     *           "changedAt": null,
                     *           "changedBy": null,
                     *           "changedByPlayer": false,
                     *           "paidWith": null,
                     *           "collected": {
                     *             "cashRon": 0,
                     *             "cardRon": 0,
                     *             "otherRon": 0
                     *           },
                     *           "ownPrice": false
                     *         }
                     *       ]
                     *     }
                     */
                    "application/json": components["schemas"]["WeeklyBookings"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["ManagedCourtNotFound"];
            409: components["responses"]["SlotTaken"];
        };
    };
    searchCourtBookings: {
        parameters: {
            query?: {
                /** @description The `nextCursor` from the previous page. Leave it out for the first page. Opaque; never build one. */
                cursor?: components["parameters"]["Cursor"];
                /** @description How many items to return. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "text": "ionescu"
                 *     }
                 */
                "application/json": components["schemas"]["CourtBookingSearch"];
            };
        };
        responses: {
            /** @description A page of bookings. Nobody found is an empty page. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourtBookingsPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
        };
    };
    getCourtBooking: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["CourtBookingId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The booking. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourtBooking"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["CourtBookingNotFound"];
        };
    };
    updateCourtBooking: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["CourtBookingId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CourtBookingPatch"];
            };
        };
        responses: {
            /** @description The booking as it is now, with its new `version`. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourtBooking"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["CourtBookingNotFound"];
            409: components["responses"]["CourtBookingConflict"];
        };
    };
    cancelCourtBooking: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["CourtBookingId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "version": 1
                 *     }
                 */
                "application/json": components["schemas"]["CourtBookingCancel"];
            };
        };
        responses: {
            /** @description The cancelled booking. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourtBooking"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["CourtBookingNotFound"];
            409: components["responses"]["CourtBookingConflict"];
        };
    };
    restoreCourtBooking: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["CourtBookingId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "version": 2
                 *     }
                 */
                "application/json": components["schemas"]["CourtBookingRestore"];
            };
        };
        responses: {
            /** @description The booking, confirmed again. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourtBooking"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["CourtBookingNotFound"];
            409: components["responses"]["CourtBookingConflict"];
        };
    };
    restoreWeeklyBookings: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["CourtBookingId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "version": 2
                 *     }
                 */
                "application/json": components["schemas"]["CourtBookingRestore"];
            };
        };
        responses: {
            /** @description The bookings that are back. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "bookings": [
                     *         {
                     *           "id": "3a7d1c9e-5b2f-4e6a-8d0c-9f1b2a3c4d04",
                     *           "courtId": "6f1e2d3c-2222-4a2b-8c9d-0e1f2a3b4c5d",
                     *           "courtName": "Teren 2",
                     *           "sportId": "tennis",
                     *           "startsAt": "2026-12-18T17:00:00Z",
                     *           "endsAt": "2026-12-18T18:30:00Z",
                     *           "lengthMinutes": 90,
                     *           "customerName": "Club juniori",
                     *           "customerPhone": null,
                     *           "priceRon": 180,
                     *           "member": false,
                     *           "paid": false,
                     *           "noShow": false,
                     *           "status": "confirmed",
                     *           "source": "manual",
                     *           "version": 1,
                     *           "seriesId": "0b9c8d7e-6f5a-4b3c-9d2e-1f0a9b8c7d6e",
                     *           "note": null,
                     *           "addedAt": "2026-12-14T08:12:00Z",
                     *           "addedBy": "Ana",
                     *           "changedAt": null,
                     *           "changedBy": null,
                     *           "changedByPlayer": false,
                     *           "paidWith": null,
                     *           "collected": {
                     *             "cashRon": 0,
                     *             "cardRon": 0,
                     *             "otherRon": 0
                     *           },
                     *           "ownPrice": false
                     *         }
                     *       ],
                     *       "taken": [
                     *         "2026-12-25"
                     *       ]
                     *     }
                     */
                    "application/json": components["schemas"]["RestoredBookings"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["CourtBookingNotFound"];
            409: components["responses"]["CourtBookingConflict"];
        };
    };
    playerChangesSeen: {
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
                 *       "changes": [
                 *         {
                 *           "bookingId": "3a7d1c9e-5b2f-4e6a-8d0c-9f1b2a3c4d04",
                 *           "at": "2026-12-18T09:41:12.318Z"
                 *         }
                 *       ]
                 *     }
                 */
                "application/json": components["schemas"]["SeenPlayerChanges"];
            };
        };
        responses: {
            /** @description Saved. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
        };
    };
    playerWasCalled: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bookingId: components["parameters"]["CourtBookingId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Saved. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
        };
    };
    createCourtBlock: {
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
                 *       "courtId": "6f1e2d3c-2222-4a2b-8c9d-0e1f2a3b4c5d",
                 *       "reason": "maintenance",
                 *       "startsAt": "2026-12-18T07:00:00Z",
                 *       "lengthMinutes": 120
                 *     }
                 */
                "application/json": components["schemas"]["CourtBlockInput"];
            };
        };
        responses: {
            /** @description The blocked time. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourtBlock"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["ManagedCourtNotFound"];
            409: components["responses"]["SlotTaken"];
        };
    };
    checkBlockSeries: {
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
                 *       "seriesId": "5c1d2e3f-4a5b-4c6d-8e7f-8091a2b3c4d5",
                 *       "courtIds": [
                 *         "6f1e2d3c-1111-4a2b-8c9d-0e1f2a3b4c5d"
                 *       ],
                 *       "reason": "other",
                 *       "startsAt": "2026-12-22T15:00:00Z",
                 *       "lengthMinutes": 60,
                 *       "every": "week",
                 *       "until": "2027-01-05"
                 *     }
                 */
                "application/json": components["schemas"]["BlockSeriesInput"];
            };
        };
        responses: {
            /** @description Every time it would block. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "times": [
                     *         {
                     *           "courtId": "6f1e2d3c-1111-4a2b-8c9d-0e1f2a3b4c5d",
                     *           "day": "2026-12-22",
                     *           "startsAt": "2026-12-22T15:00:00Z",
                     *           "endsAt": "2026-12-22T16:00:00Z",
                     *           "free": true
                     *         },
                     *         {
                     *           "courtId": "6f1e2d3c-1111-4a2b-8c9d-0e1f2a3b4c5d",
                     *           "day": "2026-12-29",
                     *           "startsAt": "2026-12-29T15:00:00Z",
                     *           "endsAt": "2026-12-29T16:00:00Z",
                     *           "free": false
                     *         }
                     *       ]
                     *     }
                     */
                    "application/json": components["schemas"]["BlockTimes"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["ManagedCourtNotFound"];
        };
    };
    createBlockSeries: {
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
                 *       "seriesId": "5c1d2e3f-4a5b-4c6d-8e7f-8091a2b3c4d5",
                 *       "courtIds": [
                 *         "6f1e2d3c-1111-4a2b-8c9d-0e1f2a3b4c5d"
                 *       ],
                 *       "reason": "other",
                 *       "startsAt": "2026-12-22T15:00:00Z",
                 *       "lengthMinutes": 60,
                 *       "every": "week",
                 *       "until": "2027-01-05"
                 *     }
                 */
                "application/json": components["schemas"]["BlockSeriesInput"];
            };
        };
        responses: {
            /** @description What was blocked and what was not. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "blocks": [
                     *         {
                     *           "id": "7b8c9d0e-1f2a-4b3c-8d4e-5f6a7b8c9d11",
                     *           "courtId": "6f1e2d3c-1111-4a2b-8c9d-0e1f2a3b4c5d",
                     *           "reason": "other",
                     *           "startsAt": "2026-12-22T15:00:00Z",
                     *           "endsAt": "2026-12-22T16:00:00Z",
                     *           "lengthMinutes": 60,
                     *           "version": 1,
                     *           "seriesId": "5c1d2e3f-4a5b-4c6d-8e7f-8091a2b3c4d5"
                     *         }
                     *       ],
                     *       "taken": [
                     *         {
                     *           "courtId": "6f1e2d3c-1111-4a2b-8c9d-0e1f2a3b4c5d",
                     *           "day": "2026-12-29",
                     *           "startsAt": "2026-12-29T15:00:00Z",
                     *           "endsAt": "2026-12-29T16:00:00Z",
                     *           "free": false
                     *         }
                     *       ]
                     *     }
                     */
                    "application/json": components["schemas"]["SavedBlockSeries"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["ManagedCourtNotFound"];
        };
    };
    deleteCourtBlock: {
        parameters: {
            query?: {
                /** @description Also the rest of its series from then on, on all its courts. */
                following?: boolean;
            };
            header?: never;
            path: {
                blockId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The time is open. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["CourtBlockNotFound"];
        };
    };
    updateCourtBlock: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                blockId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "version": 1,
                 *       "lengthMinutes": 120
                 *     }
                 */
                "application/json": components["schemas"]["CourtBlockPatch"];
            };
        };
        responses: {
            /** @description The blocked time as it is now, with its new `version`. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourtBlock"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["CourtBlockNotFound"];
            409: components["responses"]["CourtBlockConflict"];
        };
    };
    createManagedCourt: {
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
                 *       "name": "Teren 4",
                 *       "sportIds": [
                 *         "tennis"
                 *       ],
                 *       "surface": "hard",
                 *       "indoor": false,
                 *       "pricePerHourRon": 120,
                 *       "openingHours": null
                 *     }
                 */
                "application/json": components["schemas"]["ManagedCourtInput"];
            };
        };
        responses: {
            /** @description The court. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "id": "6f1e2d3c-4444-4a2b-8c9d-0e1f2a3b4c5d",
                     *       "name": "Teren 4",
                     *       "sportIds": [
                     *         "tennis"
                     *       ],
                     *       "surface": "hard",
                     *       "indoor": false,
                     *       "pricePerHourRon": 120,
                     *       "openingHours": null
                     *     }
                     */
                    "application/json": components["schemas"]["ManagedCourt"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
        };
    };
    updateManagedCourt: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                courtId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "name": "Teren 3",
                 *       "sportIds": [
                 *         "tennis"
                 *       ],
                 *       "surface": "hard",
                 *       "indoor": false,
                 *       "pricePerHourRon": 130,
                 *       "openingHours": null
                 *     }
                 */
                "application/json": components["schemas"]["ManagedCourtInput"];
            };
        };
        responses: {
            /** @description The court, and the bookings its hours leave outside. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "court": {
                     *         "id": "6f1e2d3c-3333-4a2b-8c9d-0e1f2a3b4c5d",
                     *         "name": "Teren 3",
                     *         "sportIds": [
                     *           "tennis"
                     *         ],
                     *         "surface": "hard",
                     *         "indoor": false,
                     *         "pricePerHourRon": 130,
                     *         "openingHours": null
                     *       },
                     *       "outside": {
                     *         "count": 0,
                     *         "bookings": []
                     *       }
                     *     }
                     */
                    "application/json": components["schemas"]["ManagedCourtSaved"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["ManagedCourtNotFound"];
            /** @description `court-changed`: the court is no longer as read with this `version`. Read again. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/court-changed",
                     *       "title": "Changed meanwhile",
                     *       "status": 409,
                     *       "detail": "Someone else changed this in the meantime."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    deleteManagedCourt: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                courtId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The court is out. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["ManagedCourtNotFound"];
            /** @description `court-has-bookings`: bookings on this court have not ended yet. `bookingCount` says how many. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/court-has-bookings",
                     *       "title": "Court has bookings",
                     *       "status": 409,
                     *       "detail": "Move or cancel this court's bookings first.",
                     *       "bookingCount": 0,
                     *       "bookings": []
                     *     }
                     */
                    "application/problem+json": components["schemas"]["CourtHasBookingsProblem"];
                };
            };
        };
    };
    setCourtOrder: {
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
                 *       "courtIds": [
                 *         "6f1e2d3c-1111-4a2b-8c9d-0e1f2a3b4c5d",
                 *         "6f1e2d3c-2222-4a2b-8c9d-0e1f2a3b4c5d",
                 *         "6f1e2d3c-3333-4a2b-8c9d-0e1f2a3b4c5d"
                 *       ]
                 *     }
                 */
                "application/json": components["schemas"]["CourtOrder"];
            };
        };
        responses: {
            /** @description The saved order. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "courtIds": [
                     *         "6f1e2d3c-1111-4a2b-8c9d-0e1f2a3b4c5d",
                     *         "6f1e2d3c-2222-4a2b-8c9d-0e1f2a3b4c5d",
                     *         "6f1e2d3c-3333-4a2b-8c9d-0e1f2a3b4c5d"
                     *       ]
                     *     }
                     */
                    "application/json": components["schemas"]["CourtOrder"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
        };
    };
    setManagedVenueAppBookings: {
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
                 *       "enabled": true
                 *     }
                 */
                "application/json": components["schemas"]["ManagedVenueAppBookings"];
            };
        };
        responses: {
            /** @description The switch. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "enabled": true
                     *     }
                     */
                    "application/json": components["schemas"]["ManagedVenueAppBookings"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
        };
    };
    setManagedVenueAbout: {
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
                 *       "about": "Parcare gratuită în fața bazei. Vestiare cu dușuri. Rachete de închiriat, 20 de lei."
                 *     }
                 */
                "application/json": components["schemas"]["ManagedVenueAbout"];
            };
        };
        responses: {
            /** @description The text as it was saved. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "about": "Parcare gratuită în fața bazei. Vestiare cu dușuri. Rachete de închiriat, 20 de lei."
                     *     }
                     */
                    "application/json": components["schemas"]["ManagedVenueAbout"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
        };
    };
    getCourtMembers: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The members. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "members": [
                     *         {
                     *           "id": "7c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f",
                     *           "name": "Ionescu D.",
                     *           "phone": "+40700000124",
                     *           "firstDay": "2026-11-01",
                     *           "lastDay": "2027-04-30"
                     *         }
                     *       ]
                     *     }
                     */
                    "application/json": components["schemas"]["CourtMembers"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
        };
    };
    addCourtMember: {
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
                 *       "name": "Ionescu D.",
                 *       "phone": "0700 000 124",
                 *       "firstDay": "2026-11-01",
                 *       "lastDay": "2027-04-30"
                 *     }
                 */
                "application/json": components["schemas"]["CourtMemberInput"];
            };
        };
        responses: {
            /** @description The member. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourtMember"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            409: components["responses"]["AlreadyACourtMember"];
        };
    };
    updateCourtMember: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                memberId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "name": "Ionescu D.",
                 *       "phone": "0700 000 124",
                 *       "firstDay": "2026-11-01",
                 *       "lastDay": "2027-10-31"
                 *     }
                 */
                "application/json": components["schemas"]["CourtMemberInput"];
            };
        };
        responses: {
            /** @description The member. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourtMember"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["CourtMemberNotFound"];
            /**
             * @description `already-a-member`: someone else with this phone number is a member here. `member-changed`: the member is no
             *     longer as read with this `version`. Read them again.
             */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/member-changed",
                     *       "title": "Changed meanwhile",
                     *       "status": 409,
                     *       "detail": "Someone else changed this in the meantime."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    deleteCourtMember: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                memberId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The member is deleted. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["CourtMemberNotFound"];
        };
    };
    checkMemberPrices: {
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
                 *       "phones": [
                 *         "+40700000124"
                 *       ]
                 *     }
                 */
                "application/json": components["schemas"]["MemberPricesCheck"];
            };
        };
        responses: {
            /** @description The bookings, as they were before a change. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "bookings": 3,
                     *       "nowRon": 450,
                     *       "newRon": 390
                     *     }
                     */
                    "application/json": components["schemas"]["MemberPrices"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            409: components["responses"]["CourtBookingConflict"];
        };
    };
    setManagedPrices: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ManagedPrices"];
            };
        };
        responses: {
            /** @description The saved prices. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ManagedPrices"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            /** @description `prices-changed`: the prices are not the ones with this `version` any more. Read them again. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/prices-changed",
                     *       "title": "Prices changed",
                     *       "status": 409,
                     *       "detail": "Someone else changed the prices in the meantime."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    setOpeningHours: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OpeningHoursInput"];
            };
        };
        responses: {
            /** @description The hours, and the bookings they leave outside. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OpeningHoursSaved"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            /** @description `opening-hours-changed`: the hours are no longer as read with this `version`. Read again. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/opening-hours-changed",
                     *       "title": "Changed meanwhile",
                     *       "status": 409,
                     *       "detail": "Someone else changed this in the meantime."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    addClosedDay: {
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
                 *       "date": "2026-12-25",
                 *       "reason": "Crăciun"
                 *     }
                 */
                "application/json": components["schemas"]["ClosedDayInput"];
            };
        };
        responses: {
            /** @description The closed days, soonest first, and the bookings already made on them. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "closedDays": [
                     *         {
                     *           "id": "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
                     *           "date": "2026-12-25",
                     *           "courtId": null,
                     *           "reason": "Crăciun"
                     *         }
                     *       ],
                     *       "outside": {
                     *         "count": 0,
                     *         "bookings": []
                     *       }
                     *     }
                     */
                    "application/json": components["schemas"]["ClosedDaySaved"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            404: components["responses"]["ManagedCourtNotFound"];
        };
    };
    reopenClosedDays: {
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
                 *       "closedDayIds": [
                 *         "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f"
                 *       ]
                 *     }
                 */
                "application/json": components["schemas"]["ClosedDaysToReopen"];
            };
        };
        responses: {
            /** @description The usual hours count again. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
        };
    };
    deleteClosedDay: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                closedDayId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The usual hours count again. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            /** @description `closed-day-not-found`: no such closed day at this venue. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/closed-day-not-found",
                     *       "title": "Closed day not found",
                     *       "status": 404,
                     *       "detail": "This closed day does not exist."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    setBookingRules: {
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
                 *       "slotStepMinutes": 30,
                 *       "lengthsMinutes": [
                 *         60,
                 *         90,
                 *         120
                 *       ],
                 *       "minNoticeMinutes": 60,
                 *       "maxDaysAhead": 14,
                 *       "cancelNoticeMinutes": 240
                 *     }
                 */
                "application/json": components["schemas"]["ManagedBookingRules"];
            };
        };
        responses: {
            /** @description The saved rules. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "slotStepMinutes": 30,
                     *       "lengthsMinutes": [
                     *         60,
                     *         90,
                     *         120
                     *       ],
                     *       "minNoticeMinutes": 60,
                     *       "maxDaysAhead": 14,
                     *       "cancelNoticeMinutes": 240
                     *     }
                     */
                    "application/json": components["schemas"]["ManagedBookingRules"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
            /** @description `booking-rules-changed`: the rules are no longer as read with this `version`. Read again. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/booking-rules-changed",
                     *       "title": "Changed meanwhile",
                     *       "status": 409,
                     *       "detail": "Someone else changed this in the meantime."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    setManagedVenueWhatsApp: {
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
                 *       "enabled": true
                 *     }
                 */
                "application/json": components["schemas"]["ManagedVenueWhatsAppInput"];
            };
        };
        responses: {
            /** @description The switch and the venue's link. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "enabled": true,
                     *       "link": "https://wa.me/40700000000?text=Rezervare%20demo"
                     *     }
                     */
                    "application/json": components["schemas"]["ManagedVenueWhatsApp"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["NotAVenueAdmin"];
        };
    };
    getActivity: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The numbers. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "activeNow": 3,
                     *       "today": {
                     *         "day": "2026-12-18",
                     *         "activeUsers": 14,
                     *         "newUsers": 2
                     *       },
                     *       "activeLast7Days": 41,
                     *       "activeLast30Days": 86,
                     *       "days": [
                     *         {
                     *           "day": "2026-12-16",
                     *           "activeUsers": 9,
                     *           "newUsers": 1
                     *         },
                     *         {
                     *           "day": "2026-12-17",
                     *           "activeUsers": 12,
                     *           "newUsers": 3
                     *         }
                     *       ]
                     *     }
                     */
                    "application/json": components["schemas"]["TeamActivity"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    listManagedVenues: {
        parameters: {
            query?: {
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
            /** @description A page of venues. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "items": [
                     *         {
                     *           "id": "0b9c6f5e-4a51-4d8e-9a3f-5d0a1c2e7b10",
                     *           "slug": "demo",
                     *           "name": "Baza demo Courtal",
                     *           "courtalVenueId": null,
                     *           "admins": [
                     *             {
                     *               "id": "2e3f4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b",
                     *               "firstName": "Mihai",
                     *               "email": "mihai@example.com",
                     *               "status": "active",
                     *               "invitationExpiresAt": null
                     *             }
                     *           ],
                     *           "createdAt": "2026-12-16T09:00:00Z"
                     *         }
                     *       ],
                     *       "nextCursor": null
                     *     }
                     */
                    "application/json": components["schemas"]["TeamVenuesPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    createManagedVenue: {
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
                 *       "name": "Baza demo Courtal",
                 *       "slug": "demo",
                 *       "admin": {
                 *         "firstName": "Mihai",
                 *         "email": "mihai@example.com"
                 *       }
                 *     }
                 */
                "application/json": components["schemas"]["TeamVenueInput"];
            };
        };
        responses: {
            /** @description The venue, with its admin invited. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "id": "0b9c6f5e-4a51-4d8e-9a3f-5d0a1c2e7b10",
                     *       "slug": "demo",
                     *       "name": "Baza demo Courtal",
                     *       "courtalVenueId": null,
                     *       "admins": [
                     *         {
                     *           "id": "2e3f4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b",
                     *           "firstName": "Mihai",
                     *           "email": "mihai@example.com",
                     *           "status": "invited",
                     *           "invitationExpiresAt": "2026-12-23T09:00:00Z"
                     *         }
                     *       ],
                     *       "createdAt": "2026-12-16T09:00:00Z"
                     *     }
                     */
                    "application/json": components["schemas"]["TeamVenue"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            /** @description `slug-taken`: another venue has this link name. `already-venue-admin`: this person manages a venue already. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    addVenueAdmin: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A venue that uses the calendar, from the team's list. */
                venueId: components["parameters"]["ManagedVenueId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "firstName": "Mihai",
                 *       "email": "mihai@example.com"
                 *     }
                 */
                "application/json": components["schemas"]["VenueAdminInput"];
            };
        };
        responses: {
            /** @description The admin. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "id": "2e3f4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b",
                     *       "firstName": "Mihai",
                     *       "email": "mihai@example.com",
                     *       "status": "invited",
                     *       "invitationExpiresAt": "2026-12-23T09:00:00Z"
                     *     }
                     */
                    "application/json": components["schemas"]["VenueAdmin"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["VenueNotFound"];
            /** @description `already-venue-admin`: this person manages this venue or another one already. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/already-venue-admin",
                     *       "title": "Already a venue admin",
                     *       "status": 409,
                     *       "detail": "This person already manages a venue."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    removeVenueAdmin: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A venue that uses the calendar, from the team's list. */
                venueId: components["parameters"]["ManagedVenueId"];
                /** @description The admin's link to the venue (`VenueAdmin.id`), not a user id. */
                adminId: components["parameters"]["VenueAdminId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Removed. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["VenueAdminNotFound"];
        };
    };
    inviteVenueAdminAgain: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A venue that uses the calendar, from the team's list. */
                venueId: components["parameters"]["ManagedVenueId"];
                /** @description The admin's link to the venue (`VenueAdmin.id`), not a user id. */
                adminId: components["parameters"]["VenueAdminId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The admin, with the new invitation. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "id": "2e3f4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b",
                     *       "firstName": "Mihai",
                     *       "email": "mihai@example.com",
                     *       "status": "invited",
                     *       "invitationExpiresAt": "2026-12-30T09:00:00Z"
                     *     }
                     */
                    "application/json": components["schemas"]["VenueAdmin"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["VenueAdminNotFound"];
            /** @description `already-active`: this admin already has a password. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "type": "https://courtal.app/problems/already-active",
                     *       "title": "Already active",
                     *       "status": 409,
                     *       "detail": "This admin already has a password."
                     *     }
                     */
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    anonymiseVenueCustomers: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A venue that uses the calendar, from the team's list. */
                venueId: components["parameters"]["ManagedVenueId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description How many bookings were changed. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "bookingCount": 214
                     *     }
                     */
                    "application/json": components["schemas"]["CustomersAnonymised"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["VenueNotFound"];
        };
    };
    anonymiseCustomer: {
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
                 *       "customerPhone": "+40700000124"
                 *     }
                 */
                "application/json": components["schemas"]["AnonymiseCustomerRequest"];
            };
        };
        responses: {
            /** @description How many bookings were changed. A number nobody booked with is 0. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example {
                     *       "bookingCount": 3
                     *     }
                     */
                    "application/json": components["schemas"]["CustomersAnonymised"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
}
