# ONLINE-CBT

Minimal, offline-capable course practice in plain HTML, CSS and JavaScript.

Choose a course, open its chapter dropdown, then select 10, 20, 50, a custom
number, or all available questions. Progress and saved quizzes stay separate
for each course. The interface follows system light/dark mode in black and white.

| Course | Chapters | Questions |
| --- | ---: | ---: |
| BU-CSC 419 - Agile Development and Scrum | 5 | 481 |
| BU-CSC 411 - Modelling and Simulation | 4 | 450 |

The new Modelling and Simulation bank includes 47 questions using diagrams,
worked traces and charts. Its question-to-slide evidence is recorded in
[question-sources-bu-csc-411.json](question-sources-bu-csc-411.json).

No build step or dependencies. Serve the folder over localhost or HTTPS; wait
for **Ready offline** before disconnecting. Existing installed users should open
the app online and select **Update app** when the new snapshot is ready.

See [README.txt](README.txt) for GitHub Pages and Netlify Drop hosting,
installation, progress backups, and adding courses or questions.
