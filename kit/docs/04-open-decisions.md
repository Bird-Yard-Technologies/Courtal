# Open decisions

These are not decided yet. The coding agent should not pick an answer alone. Fill in the "Decision" line once the team agrees, then the agent follows it.

## 1. Platform and stack
- **Question:** native iOS (SwiftUI), cross-platform (React Native with Expo, or Flutter), or a web app (PWA) first?
- **Things to weigh:**
  - The design follows Apple defaults and Liquid Glass, which is easiest to match natively on iOS.
  - The research audience in Cluj also uses Android.
  - The invite page (4.8 in the spec) has to work in a browser for people without the app, whatever the choice.
- **Decision:**

## 2. Backend
- **Question:** a hosted backend (for example Supabase or Firebase) or a custom API? It needs auth, a database, realtime chat, push notifications and file storage (bug report screenshots).
- **Decision:**

## 3. Sign-in methods
- **Question:** Apple, Google and email, as in the prototype? Check the current App Store review rules on sign-in options before release.
- **Decision:**

## 4. Joining through the invite link
- **Question:** does someone who opens the organiser's link join straight away, or also send a request the organiser accepts? Can they join without an account (name only, as in the prototype)?
- **Decision:**

## 5. Recurring games
- **Questions:**
  - Do the players of one week carry over to the next automatically, or does everyone confirm each week?
  - Is there a priority list by rotation, as the volleyball organiser does it?
  - When is the invite for the next occurrence sent?
- **Decision:**

## 6. Group chat lifetime
- **Questions:**
  - Does the chat close exactly at the game end time, or some hours later?
  - Is it read-only afterwards or deleted?
  - For recurring games: one chat for the whole series, or one per occurrence?
- **Decision:**

## 7. Payments
- **Question:** only payment requests (Revolut link, IBAN, cash) with "Paid" marked by hand, as in the prototype? Or real payments inside the app? Real payments need a payment provider, fees and extra legal steps.
- **Decision:**

## 8. Court booking
- **Question:** keep sending users to each venue's own booking page or phone (as now), or integrate booking with some venues later? The venue interviews show trust in a stable platform matters more than price.
- **Decision:**

## 9. Matching for Find a match
- **Questions:**
  - Which rules decide a match: same sport, level within one step, overlapping time, distance?
  - How often are open requests re-checked?
  - Are players matched with each other (to start a new game) or only with open games?
- **Decision:**

## 10. Levels and trust
- **Question:** is the level self-reported only, or confirmed by organisers after games? The volleyball organiser accepts new people only after seeing them play twice.
- **Decision:**

## 11. App language
- **Question:** the prototype UI is in English, and the invites are in Romanian and English. Should the app UI also be in Romanian, and which language is the default?
- **Decision:**

## 12. Cities at launch
- **Question:** Cluj-Napoca only, or also the other cities in the city picker (Bucharest, Brașov, Timișoara, Iași, Baia Mare)?
- **Decision:**

## 13. Feed content
- **Question:** who picks the news and events on Home, and from which sources? Achievements can be automatic.
- **Decision:**

## 14. Volleyball pilot features
- **Question:** build the P0 features from the volleyball organiser interview (permanent group, rotation priority list, sign-up deadlines, replacements in waves, attendance and payments list) inside the beta, or as a separate pilot?
- **Decision:**

## 15. Data protection
- **Question:** what personal data is stored, for how long, and what goes in the privacy policy? The app is for Romanian users, so GDPR applies. Check with someone qualified before launch.
- **Decision:**
