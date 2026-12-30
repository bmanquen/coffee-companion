# A Brew keeps its day as a calendar date

Every Brew stores `brewed_on`, a plain `date`, beside `created_at`, a UTC
timestamp. `created_at` is the moment it was saved and orders lists.
`brewed_on` is the calendar day on the phone or browser that logged it, and
it never changes.

Each rule about days compares two calendar dates: a Roast Date may not be
after the Brew Day, and Days Off Roast counts from the Roast Date to the
Brew Day. Comparing a calendar date with a timestamp needs a time zone, and
we had none. The server guessed the most lenient one, UTC+14, and the web
form guessed the editor's, so the two could disagree, and Days Off Roast
could change by a day depending on where it was read.

The app sends the day when it logs a Brew. The server accepts it only within
the days it could be somewhere on Earth right now, UTC−12 to UTC+14. A
request without one, from an older build, gets the later of the server's UTC
day and the Roast Date, so it never stores a Roast Date after its own day.
Brews logged before this got the same rule from `created_at`, raising the
UTC day to the Roast Date only when UTC+14 still allowed it. An old Brew logged
late in the evening west of UTC gets the next day, so its Days Off Roast
reads one day higher than before and an edit allows a Roast Date one day
later. No zone was stored, so the local day can't be recovered.

We keep no time zone on a Brew. Only the day matters to these rules, and a
zone name is one more value to keep right.
