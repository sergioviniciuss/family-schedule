# Trips: design

Status: approved

## Why

The app tracks where our daughter sleeps while we visit both sides of the family.
Last trip it worked, but every night had to be saved one by one, the totals covered
the last 60 days instead of the trip, and nothing helped keep the nights even.

## Goals

- Group nights into trips, with totals for exactly that trip.
- Log or plan a whole stay in one go.
- Show how to split the open nights to end about even.

## Not included

- Sharing with other people, hosting, or working offline.
- More than one child.
- Comparing trips beyond seeing their totals in the list.

It has failed if logging tonight takes more than one tap from the trip page, or if
any night already saved is lost or changed.

## Approaches

1. **A trip is a name and a date range; nights stay as they are (recommended).**
   A trip shows every saved night between its dates. Old nights appear as soon as a
   trip covers them, with nothing to convert. Trips cannot overlap.
2. **Save stays instead of nights.** Closer to how stays look on screen, but all saved
   nights must be converted, and overlapping stays need extra rules.
3. **Link each night to a trip.** Allows overlapping trips, which we don't need, and
   the link can disagree with the dates.

## Data

- New `Trip`: name, first night, last night, owner.
- `Location` gets "counts towards the balance", on by default.
- `SleepEntry` does not change: still one location per night.

The migration only adds these. `dev.db` is backed up first, and the nights are compared
before and after. Migrations are currently ignored by git, so a fresh copy of the project
cannot create its database with `migrate deploy`; they will be tracked from now on.

## Screens

- **Trips** (replaces the dashboard; `/dashboard` redirects here): each trip with its
  dates, progress and totals, and a "New trip" button.
- **New or edit trip:** name, first night, last night. Deleting a trip keeps its nights.
- **Trip:** as in the prototype.
  - Nights slept per location, plus planned nights, and a timeline.
  - The balance hint.
  - Past nights not logged yet, with a button to fill them.
  - "Where is she sleeping tonight?", one tap per location.
  - Calendar: tap the first night, then the last, then a location or "Clear".
    It says how many saved nights will be replaced.
  - Stays: tap one to change it.
- **Locations:** a "Counts towards the balance" switch. A hotel or beach house is a
  normal location with this turned off.

The old dashboard's date range picker, statistics cards and one-night form are removed,
as is the delete button from `main`; "Clear" replaces it.

## Rules

- A date means the night that starts on that day, in the browser's timezone.
- Nights after today are planned. They become slept when their date arrives.
- The hint appears when exactly two locations count towards the balance. It includes
  planned nights. Otherwise only the totals are shown.
- A trip lasts at most 366 nights.

## API

- `GET`, `POST`, `PATCH` and `DELETE /api/trips`
- `PUT /api/sleep-entries/range`: set or clear one location for a range of nights.
  All nights are saved, or none are.

Every route checks the session, and that the trip or location belongs to the user.

## Testing

- Unit tests for the stay, count and hint calculations, including month ends.
- API tests for ownership, overlapping trips, replacing, clearing and all-or-nothing saves.
- Page tests for tonight, catching up and selecting a range.
- The suite in Berlin, São Paulo and UTC, then a run in the browser at phone and
  desktop sizes against a copy of the database.

## Order of work

1. Commit the finished security and date fixes, separately.
2. Merge `main`, and create `feature/trips` from the result.
3. Data and API, then the trip screens, then remove the old dashboard parts.

Nothing is pushed until asked.
