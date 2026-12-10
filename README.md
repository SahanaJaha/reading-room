# Our Reading Room

A family catalogue for the books in our house, in print, as ebooks and as audiobooks. Each reader has their own bookcase with three shelves: **Reading**, **Want to Read** and **Read**. You fill the shelves from books we already own. Every book has a catalogue card with its cover, page count and synopsis, plus everyone's ratings, reviews and comments.

**Live site:** https://sahanajaha.github.io/reading-room/

Until Firebase is connected (below), the site runs in **demo mode**. Demo mode keeps everything in your own browser and lets you switch between Dad, Sister and Me to try it out.

## What it does

- **Bookcase (home):** your Reading, Want to Read and Read shelves, with page progress and star ratings. You can switch to Dad's or Sister's bookcase to see theirs. Use "Find a book in the house" or the + slot on any shelf to place a book from the catalogue.
- **What should I read?** A lucky dip that runs a light along the shelf and pulls out a random unread book. You can narrow it by genre or length.
- **Drag and drop:** on a computer, drag books between your Reading, Want to Read and Read shelves.
- **Challenges:** a yearly book goal for each reader, with a progress ring, a pace check, pages read, reading streaks, favourite genres and the year's finished books.
- **Barcode scanning:** in Library tools (or *Scan* in Add a book), point a phone camera at the barcode on the back of a book; every scan is looked up and can be added in one go. You can also type ISBNs.
- **Covers or spines:** switch any shelf between front covers and a spines-only view, where books stand like a real bookcase with the title and author on the spine. Each series is bound in its own matching colour.
- **Catalogue:** every book, searchable by title, author, series or `#tag`. You can filter by genre and format (print, ebook, audiobook) and sort by title, author, series order, family rating or length. Each series stacks into one bundle; open it to see the books in reading order and how many you've read.
- **Catalogue card:**
  - details: cover, synopsis, pages, year, series and where the book is kept
  - your own shelf, page progress, stars, favourite and review
  - the family's shelves and reviews for that book
  - comments and tags
  - edit, refresh details, or remove the book
- **Family reviews:** every review and comment, newest first.
- **Lent out:** books away from the house, and who has them.
- **Library tools:**
  - add a book by looking it up on Open Library (title, author or ISBN)
  - add many books at once
  - fill in missing covers and synopses
  - download the whole catalogue as a CSV backup

Each person signs in with their own Google account. Anyone in the family can add or edit books. Your shelves, ratings, reviews and comments can only be changed by you, and the database rules enforce this, not just the page.

## Connecting the family (one-time setup, about 15 minutes)

You need one free Firebase project. It holds the sign-ins and the shared catalogue.

1. **Create the project.** Go to <https://console.firebase.google.com> and choose **Create a project**. Name it something like `reading-room`. You can turn off Google Analytics. The free Spark plan is enough.
2. **Turn on Google sign-in.** Go to **Build → Authentication → Get started → Sign-in method → Google → Enable**, then save. Under **Authentication → Settings → Authorized domains**, add `sahanajaha.github.io`.
3. **Create the database.** Go to **Build → Firestore Database → Create database**. Choose **production mode** and the location nearest you.
4. **Add the security rules.** In Firestore, open the **Rules** tab. Paste in everything from [`firestore.rules`](firestore.rules). Replace the three example addresses with the Google accounts for Dad, Sister and you, then press **Publish**. Only those three accounts will be able to see or change anything.
5. **Connect the site.** Open **Project settings** (the gear icon) **→ General → Your apps** and click the **web** icon (`</>`). Register an app called `Reading Room`; you don't need Firebase Hosting. Copy the `firebaseConfig` object it shows. Then on GitHub, open [`js/config.js`](js/config.js), click the pencil to edit, and replace `firebase: null` with what you copied:

   ```js
   firebase: {
     apiKey: "…",
     authDomain: "reading-room-xxxx.firebaseapp.com",
     projectId: "reading-room-xxxx",
     storageBucket: "reading-room-xxxx.appspot.com",
     messagingSenderId: "…",
     appId: "…"
   },
   ```

   Commit the change. GitHub Pages republishes in a minute or two. These values are meant to be public; the rules from step 4 are what protect the data.
6. **Optional: more synopses.** Open Library doesn't have a synopsis for every book, so the site falls back to Google Books. Google Books needs a free key once it's used regularly:
   1. In <https://console.cloud.google.com>, pick the same project.
   2. Go to **APIs & Services → Library → Books API → Enable**.
   3. Go to **Credentials → Create credentials → API key**.
   4. Restrict the key to the Books API and to the website `https://sahanajaha.github.io/*`.
   5. Paste the key into `googleBooksKey` in `js/config.js`.

   Without a key, any book still missing a synopsis can be filled in by hand under "Edit details".
7. **Sign in.** Each person opens the site, signs in with Google, and picks a display name and colour. The first person should press **Load the 135 books from our book list** on the empty bookcase, or **Import … books from our book list** if some are already in. This is the family book-list PDF plus the shelf photo; books already catalogued are skipped. Covers, page counts and synopses fill in automatically.

## Adding the rest of the library

- **One book:** press **Add a book**, type the title and author or scan the ISBN from the back cover, press **Look up**, and pick the right edition.
- **A shelf at a time:** under **Library tools → Add many at once**, type one book per line in the form `Title | Author | Genre | print, ebook, audio`. Covers and synopses are looked up afterwards.
- Books tagged `#check edition` were hard to read in the first photo, so confirm their titles.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `css/style.css` | The page and its design |
| `js/app.js` | Views, shelves, catalogue cards, forms |
| `js/store-firebase.js` | Google sign-in and the shared Firestore database |
| `js/store-demo.js` | Demo mode (saved in the browser) |
| `js/lookup.js` | Covers, page counts and synopses from Open Library and Google Books |
| `js/seed.js` | The 135 books from the family book list and shelf photo |
| `js/config.js` | Library name, Firebase settings, optional Google Books key |
| `firestore.rules` | Who may read and write what |

To run it on your own computer, start a local web server in this folder (`python3 -m http.server`) and open <http://localhost:8000>. Add `?demo` to any address (for example <https://sahanajaha.github.io/reading-room/?demo>) to try the site in demo mode without signing in.

Cover images and book details come from [Open Library](https://openlibrary.org) and Google Books.
