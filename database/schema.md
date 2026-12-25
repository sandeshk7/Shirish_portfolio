# Data Store Schema

All data is stored as plain JSON files in `/data` (one file per collection).
Each file contains a JSON array of records. The store helper
(`server/db/store.js`) creates missing files automatically with `[]`.

## Common fields

Every record managed through the store gets these fields:

| Field        | Type   | Notes                                      |
| ------------ | ------ | ------------------------------------------ |
| `id`         | number | Auto-incrementing, assigned on insert      |
| `created_at` | string | ISO 8601 timestamp, set on insert          |
| `updated_at` | string | ISO 8601 timestamp, refreshed on updates   |

`sort_order` is a zero-based integer used by `reorder()` for manual ordering.

---

## admins.json

Admin accounts used for authentication.

| Field           | Type   | Notes                       |
| --------------- | ------ | --------------------------- |
| `id`            | number | Primary identifier          |
| `email`         | string | Unique, lowercased          |
| `password_hash` | string | bcrypt hash of the password |

## categories.json

Category tree. Nesting is expressed with `parent_id` and may go to any depth
(`parent_id` is `null` for top-level categories).

| Field          | Type    | Notes                              |
| -------------- | ------- | ---------------------------------- |
| `id`           | number  | Primary identifier                 |
| `name`         | string  | Display name                       |
| `slug`         | string  | URL-safe unique key                |
| `parent_id`    | number  | Parent category id, or `null`      |
| `sort_order`   | number  | Order among siblings               |
| `is_published` | boolean | Whether it is publicly visible     |

## clients.json

| Field         | Type   | Notes                          |
| ------------- | ------ | ------------------------------ |
| `id`          | number | Primary identifier             |
| `name`        | string | Client name                    |
| `slug`        | string | URL-safe unique key            |
| `category_id` | number | Related category id            |
| `sort_order`  | number | Display order                  |

## projects.json

| Field           | Type   | Notes                                  |
| --------------- | ------ | -------------------------------------- |
| `id`            | number | Primary identifier                     |
| `title`         | string | Project title                          |
| `slug`          | string | URL-safe unique key                    |
| `description`   | string | Project description                    |
| `category_id`   | number | Related category id                    |
| `client_id`     | number | Related client id                      |
| `campaign_name` | string | Campaign name                          |
| `year`          | number | Project year                           |
| `status`        | string | `draft` or `published`                 |
| `is_featured`   | boolean| Highlight on the site                  |
| `sort_order`    | number | Display order                          |
| `cover_media_id`| number | Related media id used as the cover     |

## media.json

| Field        | Type   | Notes                          |
| ------------ | ------ | ------------------------------ |
| `id`         | number | Primary identifier             |
| `project_id` | number | Related project id             |
| `file_path`  | string | Path to the stored file        |
| `thumb_path` | string | Path to the thumbnail          |
| `type`       | string | `image` or `video`             |
| `alt_text`   | string | Accessibility text             |
| `caption`    | string | Optional caption               |
| `sort_order` | number | Display order                  |

## services.json

| Field          | Type    | Notes                              |
| -------------- | ------- | ---------------------------------- |
| `id`           | number  | Primary identifier                 |
| `group`        | string  | Service group name                 |
| `title`        | string  | Service title                      |
| `slug`         | string  | URL-safe unique key                |
| `description`  | string  | Service description                |
| `deliverables` | array   | List of deliverables               |
| `use_cases`    | array   | List of use cases                  |
| `thumbnail`    | string  | Thumbnail path                     |
| `sort_order`   | number  | Display order                      |
| `is_published` | boolean | Whether it is publicly visible     |

## case_studies.json

| Field           | Type    | Notes                              |
| --------------- | ------- | ---------------------------------- |
| `id`            | number  | Primary identifier                 |
| `project_id`    | number  | Related project id                 |
| `title`         | string  | Case study title                   |
| `slug`          | string  | URL-safe unique key                |
| `summary`       | string  | Short summary                      |
| `content`       | string  | Full case study body               |
| `cover_media_id`| number  | Related media id used as the cover |
| `sort_order`    | number  | Display order                      |
| `is_published`  | boolean | Whether it is publicly visible     |

## experience.json

| Field        | Type   | Notes                                  |
| ------------ | ------ | -------------------------------------- |
| `id`         | number | Primary identifier                     |
| `role`       | string | Job title / role                       |
| `company`    | string | Company or client                      |
| `description`| string | Description of the work                |
| `start_date` | string | ISO date (e.g. `2023-01-01`)           |
| `end_date`   | string | ISO date, or `null` if current         |
| `sort_order` | number | Display order                          |

## settings.json

Key/value site settings, stored as records so the same store API applies.

| Field   | Type   | Notes                                   |
| ------- | ------ | --------------------------------------- |
| `id`    | number | Primary identifier                      |
| `key`   | string | Setting key (e.g. `hero_text`)          |
| `value` | any    | Setting value (string, object, array…)  |

## contact_messages.json

| Field       | Type    | Notes                          |
| ----------- | ------- | ------------------------------ |
| `id`        | number  | Primary identifier             |
| `name`      | string  | Sender name                    |
| `email`     | string  | Sender email                   |
| `subject`   | string  | Message subject                |
| `message`   | string  | Message body                   |
| `is_read`   | boolean | Whether an admin has read it   |

---

## Storage behaviour

- Files live in `/data` and are created on first access with `[]`.
- Writes are serialized per collection so concurrent requests cannot corrupt a file.
- Each write first copies the previous file to `<collection>.json.bak`, then
  writes to a temporary file and atomically renames it over the original.
- Set the `DATA_DIR` environment variable to override the data directory
  (used by the test script).
