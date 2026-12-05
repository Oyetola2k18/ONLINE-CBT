Course Practice
Offline MCQ practice for multiple courses

INCLUDED COURSES
BU-CSC 419 - Agile Development and Scrum: 481 questions across five chapters.
BU-CSC 411 - Modelling and Simulation: 450 questions across four topics
(100 introductory, 110 modelling/study steps, 100 model types/applications,
140 discrete-event simulation/queues). The new course includes 47 diagram
questions. There are 931 questions overall, shown separately by course.

RUN LOCALLY
This is a complete static site. No backend, npm install, build step, frameworks,
external fonts, or CDNs are required.

1. Clone/download this repository, or extract the app ZIP into a folder.
2. Serve that folder over HTTP. If Python is installed, open a terminal in the
   folder and run: python -m http.server 8000
3. Open http://localhost:8000 in your browser.

Opening index.html directly as a file will not enable the service worker and
may block loading course JSON files. Use localhost or an HTTPS host.

FIRST OFFLINE USE AND INSTALLATION
Visit the served app while online and wait for its offline-ready message. The
service worker downloads the app, course catalog, every listed course bank,
and every referenced question image, even for courses you have not opened. After that successful download, the app can run without a connection.
Use your browser's Install app / Add to Home Screen option when available.
Installation availability depends on your browser and device.

GITHUB PAGES
1. Create a GitHub repository and upload the CONTENTS of this folder, including
   assets/ and icons/. index.html must be at the publishing root.
2. In the repository, open Settings > Pages.
3. Choose Deploy from a branch, select your branch and /(root), then Save.
4. Open the HTTPS Pages URL after deployment finishes.
All URLs are relative, so a project URL such as username.github.io/repository/
works without changing paths. The included .nojekyll file keeps the app static.
You do not need to configure an app build command.

NETLIFY DROP
1. Extract the ZIP first.
2. Open https://app.netlify.com/drop and sign in if prompted.
3. Drop the folder whose immediate contents include index.html, style.css,
   app.js, courses.json, every question bank, manifest.json, sw.js, assets/, and
   icons/.
4. Open the HTTPS URL Netlify provides. For an update, use the same project's
   Production deploys / Deploys dropzone to upload the revised folder, keeping
   its URL and stored browser progress.

USING THE APP
Choose a course, open the Chapters dropdown to select all or individual
chapters, then choose 10, 20, 50, a custom number, or all available questions.
Open Practice options to change the order or mode. Image questions
use the bundled diagrams. Select an option to see immediate feedback and the
explanation, then continue. Desktop shortcuts are 1-4 to answer and Enter for
the next question. Quitting preserves the unfinished quiz for later resumption.

Progress and saved quizzes are kept separately for each course in this browser
on this site. Switching courses preserves both courses. Your last course is
restored the next time you open the app. Existing Agile progress is preserved.
Attempts, correct/wrong counts,
last result, and last-seen time are kept per question. A question is mastered
after two consecutive correct answers. A wrong answer puts it in the wrong bank;
it leaves that bank only after two consecutive correct answers. Chapter accuracy
uses all recorded attempts, while seen/mastered/wrong-bank counts refer to
distinct questions.

Export progress regularly if you want a backup or to move to another device.
The backup contains progress only, including counters and wrong-bank streaks;
the saved quiz remains on its original device. Import replaces this device's
progress for the selected course and clears that course's saved quiz after
confirmation. A backup from another course is rejected. Importing the same backup
twice does not add its attempts twice. Unavailable question IDs are ignored.
Reset course progress requires confirmation and affects only the selected course.
Progress is stored separately for each browser and site origin/app path; moving
to a different host or URL may require exporting and importing your progress.
Private browsing and clearing site data can remove browser-local progress.

ADD OR REPLACE QUESTIONS
courses.json lists the available courses and their bank filenames:
{
  "courses": [
    {"id": "bu-csc-419", "name": "BU-CSC 419 - Agile Development and Scrum", "bank": "questions.json"},
    {"id": "bu-csc-411", "name": "BU-CSC 411 - Modelling and Simulation", "bank": "questions-bu-csc-411.json"}
  ]
}

Edit the selected course's bank as valid JSON. Its course name must match the
catalog name exactly. Each course keeps its own chapters and questions.
The bank's outer shape is:
{
  "course": "BU-CSC 419 - Agile Development and Scrum",
  "chapters": [{"id": "ch1", "title": "Lecture title", "questions": [
    {"id": "ch1-q001", "topic": "Topic", "question": "Question text?",
     "options": ["First", "Second", "Third", "Fourth"], "answer": 1,
     "explanation": "Why the second option is correct.", "difficulty": "easy"}
  ]}]
}

Use exactly four distinct options. answer is ZERO-BASED: 0 means the first
option, 3 means the fourth. The app shuffles the options while preserving the
correct answer. difficulty must be easy, medium, or hard.

Keep each question ID unique and stable. When correcting the wording of the
same question, retain its ID to preserve progress. When replacing a question
with a different learning item, give it a new ID so old attempts are not reused.
Progress for IDs that remain in the bank is kept; removed IDs are ignored.
Chapter IDs must also be unique, and every chapter needs a title and questions.

For an image question, add this optional field to the question:
"image": {"src": "assets/questions/my-diagram.svg", "alt": "Describe the visible diagram without giving away its answer."}
Put the file at that local path. PNG, JPG, WebP, and SVG images can also be used.
Use paths relative to this app folder; avoid remote URLs. Keep accessible alt
text meaningful. The service worker discovers and precaches all image.src paths
from every course bank in courses.json, including images added later.

ADD ANOTHER COURSE
1. Create a new bank JSON in the app root with a filename such as
   questions-bu-csc-400.json. Use letters, digits, and hyphens in the filename.
2. Add its unique stable lowercase course ID, full name, and bank filename to
   courses.json. IDs use letters, digits, and hyphens. Do not change an existing
   course ID: saved progress is associated with that course.
3. Use unique stable chapter and question IDs inside each bank. Use a course
   prefix for new question IDs to make backups easy to identify.
4. Add any local diagrams, bump sw.js VERSION, and publish the entire app.
The course selector, chapter counts, statistics, and offline download update
automatically from the catalog. A missing bank or diagram prevents the new
offline snapshot from installing; the previous installed version stays usable.

PUBLISHING AN UPDATE
1. Save the revised bank(s), courses.json, and any added image/app files.
2. Change VERSION near the top of sw.js, for example '2.0.0' to '2.0.1'.
3. Upload the entire revised folder to the SAME hosting location.
4. Visit online. When the update has fully downloaded, the app shows Update
   ready. Choose Update app to activate it and reload with saved progress.
   Unchanged questions stay in the saved quiz; edited or removed questions are
   removed from that quiz to prevent mismatched options or explanations.

The versioned cache uses a cache-first snapshot. Changing any bank alone
without bumping sw.js VERSION will keep the installed cached version. If any
required app file, course bank, or question image fails to download, installation of that
update fails and the existing offline snapshot remains available. Keep an
online tab open long enough for the new version to download. Update checks also
run when the app is opened or brought back to the foreground while online.

FILES
index.html       App screens and accessible controls
style.css        Monochrome mobile-first layout and system light/dark appearance
app.js           Quiz, saved progress, import/export, and update handling
courses.json     Course selector catalog and bank filenames
questions.json   Agile Development and Scrum bank (481 questions)
questions-bu-csc-411.json  Modelling and Simulation bank (450 questions)
question-sources-bu-csc-411.json  Source PDF pages for each new question
manifest.json    Installable web-app metadata
sw.js            Offline cache and update lifecycle
icon.svg         Simple scalable icon
icons/           PWA PNG icons
assets/questions/ Bundled question diagrams

There is no server database, account system, analytics, or cross-device sync.

OFFICIAL HOSTING REFERENCES
GitHub Pages publishing source:
https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
Netlify manual deploys:
https://docs.netlify.com/deploy/create-deploys/
