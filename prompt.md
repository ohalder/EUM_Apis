### Master prompt: Generate Dev/Stage request YAMLs from a Test YAML

You are working inside the repository root. Your task is to take a request YAML that exists under `collections/DXF-1343_Test/` and generate environment-specific copies for Dev and Stage that mirror the Test request, updating only the base URL variable and the request `id`.

### Source and targets
- **Source (Test)**: `collections/DXF-1343_Test/{fileName}.yaml`
- **Targets**:
  - Dev → `collections/DXF-1343_Dev/{fileName}.yaml`
  - Stage → `collections/DXF-1343_Stage/{fileName}.yaml`

### Base URL variable mapping (from `variables/globalVariable.json`)
- Test: `{{urltest}}`
- Dev: `{{urldev}}`
- Stage: `{{urlstage}}`

### Requirements
1. Read the source Test YAML (e.g., `collections/DXF-1343_Test/_guestServiceHealth.yaml`).
2. Create Dev and Stage copies with identical structure and fields, preserving formatting, spacing, and key order.
3. In the copies, update only:
   - `url`: replace `{{urltest}}` with the environment-appropriate variable (`{{urldev}}` for Dev, `{{urlstage}}` for Stage). Keep the rest of the path unchanged (e.g., `/health`).
   - `id`: generate a new UUIDv4 for each new file so all requests have unique IDs.
4. Keep all other fields exactly the same: `method`, `urlContent`, `bodyType`, `headers`, `auth`, and `validation`.
5. If the target file already exists, update only the `url` (variable token) and ensure it has a valid `id` (generate a new UUID if missing). Do not alter unrelated content.
6. Do not introduce additional indentation, tabs/spaces changes, or reformat YAML.

### Example transformation (from Test to Dev/Stage)
- Source (Test):
  - `url: '{{urltest}}/health'`
- Dev copy:
  - `url: '{{urldev}}/health'`
- Stage copy:
  - `url: '{{urlstage}}/health'`

### Files to create/update now
Using the above rules, take `collections/DXF-1343_Test/_guestServiceHealth.yaml` as the source and ensure the following exist and are up to date:
- `collections/DXF-1343_Dev/_guestServiceHealth.yaml`
- `collections/DXF-1343_Stage/_guestServiceHealth.yaml`

### Acceptance criteria
- Dev and Stage YAMLs exist at the specified paths.
- Each has a unique UUIDv4 in the `id` field.
- Only the `url` base variable differs appropriately by environment; all other fields match the Test file.
- Formatting and indentation are preserved.
