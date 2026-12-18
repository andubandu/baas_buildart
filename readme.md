# API & Route Documentation

Base URL: `http://localhost:3000`

## Authentication

Protected routes require admin authentication via **either**:

1. **Session Cookie** (`connect.sid`): Obtained by logging in via `POST /admin/login`.
2. **Bearer Token**: Header `Authorization: Bearer <ADMIN_PASSWORD>`
3. **Custom Header**: Header `x-admin-password: <ADMIN_PASSWORD>`

### Auth Middleware Behavior
- **API routes** (`requireApiAuth`): Returns `401 Unauthorized` JSON `{ "error": "You must be logged in as admin to have access" }` if unauthenticated.
- **Web/Admin routes** (`requireAuth`): Redirects (`302`) to `/admin/login?warning=1` if unauthenticated.

---

## General Routes

### `GET /`
Redirects to the admin dashboard or login page based on session state.

- **Auth**: None
- **Expected Response**:
  - `302 Found` -> `/admin` (if `req.session.authenticated` is truthy)
  - `302 Found` -> `/admin/login` (otherwise)

---

## JSON API Routes

### `GET /projects`
Fetch all projects.

- **Auth**: Required (`requireApiAuth`)
- **How to Send**:
  ```bash
  curl -X GET http://localhost:3000/projects \
    -H "Authorization: Bearer <ADMIN_PASSWORD>"
  ```
- **Expected Responses**:
  - `200 OK` (`application/json`): Array of project objects.
    ```json
    [
      {
        "_id": "65f1a2b3c4d5e6f7a8b9c0d1",
        "name": "Skyline Tower",
        "subtitle": "Modern living in the city center",
        "subtitle_en": "Modern living in the city center",
        "location": "Yerevan, Kentron",
        "location_en": "Yerevan, Kentron",
        "status": "ongoing",
        "year": 2026,
        "apartments": 120,
        "floors": 16,
        "image": "https://res.cloudinary.com/.../image/upload/.../main.jpg",
        "other_images": [
          "https://res.cloudinary.com/.../image/upload/.../img1.jpg",
          "https://res.cloudinary.com/.../image/upload/.../img2.jpg"
        ],
        "apartments_available": 45
      }
    ]
    ```
  - `401 Unauthorized` (`application/json`):
    ```json
    { "error": "You must be logged in as admin to have access" }
    ```
  - `500 Internal Server Error` (`application/json`):
    ```json
    { "error": "Failed to fetch projects" }
    ```

---

### `GET /projects/:id`
Fetch a single project by MongoDB ObjectId.

- **Auth**: Required (`requireApiAuth`)
- **Path Parameters**:
  - `id` (string): Valid MongoDB ObjectId.
- **How to Send**:
  ```bash
  curl -X GET http://localhost:3000/projects/<PROJECT_ID> \
    -H "x-admin-password: <ADMIN_PASSWORD>"
  ```
- **Expected Responses**:
  - `200 OK` (`application/json`): Single project object.
    ```json
    {
      "_id": "65f1a2b3c4d5e6f7a8b9c0d1",
      "name": "Skyline Tower",
      "subtitle": "Modern living in the city center",
      "subtitle_en": "Modern living in the city center",
      "location": "Yerevan, Kentron",
      "location_en": "Yerevan, Kentron",
      "status": "ongoing",
      "year": 2026,
      "apartments": 120,
      "floors": 16,
      "image": "https://res.cloudinary.com/.../image/upload/.../main.jpg",
      "other_images": [
        "https://res.cloudinary.com/.../image/upload/.../img1.jpg",
        "https://res.cloudinary.com/.../image/upload/.../img2.jpg"
      ],
      "apartments_available": 45
    }
    ```
  - `400 Bad Request` (`application/json`):
    ```json
    { "error": "Invalid project ID format" }
    ```
  - `401 Unauthorized` (`application/json`):
    ```json
    { "error": "You must be logged in as admin to have access" }
    ```
  - `404 Not Found` (`application/json`):
    ```json
    { "error": "Project not found" }
    ```
  - `500 Internal Server Error` (`application/json`):
    ```json
    { "error": "Failed to fetch project" }
    ```

---

## Admin Authentication Routes

### `GET /admin/login`
Render the admin login page.

- **Auth**: None
- **Query Parameters**:
  - `warning` (optional): If present, renders a warning message (`"You must be logged in as admin to have access"`).
- **Expected Responses**:
  - `302 Found` -> `/admin` (if already authenticated in session)
  - `200 OK` (`text/html`): Renders `views/login.ejs`.

---

### `POST /admin/login`
Authenticate as admin and start a session.

- **Auth**: None
- **Body** (`application/x-www-form-urlencoded` or `application/json`):
  - `password` (string, required): Must match `ADMIN_PASSWORD`.
- **How to Send**:
  ```bash
  curl -X POST http://localhost:3000/admin/login \
    -H "Content-Type: application/json" \
    -d '{"password": "<ADMIN_PASSWORD>"}' \
    -c cookies.txt
  ```
- **Expected Responses**:
  - `302 Found` -> `/admin` (sets `connect.sid` session cookie, valid for 4 hours)
  - `401 Unauthorized` (`text/html`): Re-renders `views/login.ejs` with error `"Incorrect password"`.

---

### `POST /admin/logout`
Destroy the current session and clear the session cookie.

- **Auth**: None
- **How to Send**:
  ```bash
  curl -X POST http://localhost:3000/admin/logout -b cookies.txt
  ```
- **Expected Response**:
  - `302 Found` -> `/admin/login` (clears `connect.sid` cookie).

---

## Admin Dashboard & Project Management Routes

> **Note on Method Override**: `method-override` is enabled for `_method`. HTML forms can send `POST` requests with `?_method=PUT` or `?_method=DELETE` to target `PUT` and `DELETE` routes.

### `GET /admin`
Render the admin dashboard with all projects sorted by `year` descending.

- **Auth**: Required (`requireAuth`)
- **Expected Responses**:
  - `200 OK` (`text/html`): Renders `views/dashboard.ejs` with `projects`.
  - `302 Found` -> `/admin/login?warning=1` (if unauthenticated)
  - `500 Internal Server Error` (`text/plain`): `"Failed to load dashboard"`

---

### `GET /project/new`
Render the form to create a new project.

- **Auth**: Required (`requireAuth`)
- **Expected Responses**:
  - `200 OK` (`text/html`): Renders `views/form.ejs` with `project: null`.
  - `302 Found` -> `/admin/login?warning=1` (if unauthenticated)

---

### `POST /project/new`
Create a new project. Supports uploading images to Cloudinary (`projects` folder, max 4 MB per file).

- **Auth**: Required (`requireAuth`)
- **Content-Type**: `multipart/form-data` (for file uploads) or `application/x-www-form-urlencoded` / `application/json`
- **Body / Form Fields**:
  - `name` (string)
  - `subtitle` (string)
  - `subtitle_en` (string)
  - `location` (string)
  - `location_en` (string)
  - `status` (string)
  - `year` (number, optional -> `null` if omitted)
  - `apartments` (number, optional -> `0` if omitted)
  - `floors` (number, optional -> `null` if empty/omitted)
  - `apartments_available` (number, optional -> `0` if omitted)
  - `image` (string, optional): Main image URL (overridden if `image_file` is uploaded).
  - `image_file` (file, optional, max 1): Uploaded to Cloudinary.
  - `other_images` (string, optional): Newline-separated list of image URLs.
  - `other_images_files` (files, optional, max 15): Uploaded to Cloudinary and appended to `other_images`.
- **How to Send**:
  ```bash
  curl -X POST http://localhost:3000/project/new \
    -H "Authorization: Bearer <ADMIN_PASSWORD>" \
    -F "name=Skyline Tower" \
    -F "year=2026" \
    -F "image_file=@/path/to/main.jpg"
  ```
- **Expected Responses**:
  - `302 Found` -> `/admin` (on success)
  - `302 Found` -> `/admin/login?warning=1` (if unauthenticated)
  - `500 Internal Server Error` (`text/plain`): `"Error creating project: <message>"`

---

### `GET /project/:id/edit`
Render the edit form for an existing project.

- **Auth**: Required (`requireAuth`)
- **Path Parameters**:
  - `id` (string): Valid MongoDB ObjectId.
- **Expected Responses**:
  - `200 OK` (`text/html`): Renders `views/form.ejs` with `project`.
  - `302 Found` -> `/admin/login?warning=1` (if unauthenticated)
  - `400 Bad Request` (`text/plain`): `"Invalid project ID format"`
  - `404 Not Found` (`text/plain`): `"Project not found"`
  - `500 Internal Server Error` (`text/plain`): `"Failed to load edit form"`

---

### `PUT /project/:id`
Update an existing project by ID. Accepts the same fields and file uploads as `POST /project/new`.

- **Auth**: Required (`requireAuth`)
- **Path Parameters**:
  - `id` (string): Valid MongoDB ObjectId.
- **How to Send**:
  ```bash
  curl -X PUT http://localhost:3000/project/<PROJECT_ID> \
    -H "Authorization: Bearer <ADMIN_PASSWORD>" \
    -F "name=Updated Tower" \
    -F "apartments_available=5"
  ```
- **Expected Responses**:
  - `302 Found` -> `/admin` (on success)
  - `302 Found` -> `/admin/login?warning=1` (if unauthenticated)
  - `400 Bad Request` (`text/plain`): `"Invalid project ID format"`
  - `404 Not Found` (`text/plain`): `"Project not found"`
  - `500 Internal Server Error` (`text/plain`): `"Error updating project: <message>"`

---

### `DELETE /project/:id`
Delete a project by ID.

- **Auth**: Required (`requireAuth`)
- **Path Parameters**:
  - `id` (string): Valid MongoDB ObjectId.
- **How to Send**:
  ```bash
  curl -X DELETE http://localhost:3000/project/<PROJECT_ID> \
    -H "Authorization: Bearer <ADMIN_PASSWORD>"
  ```
- **Expected Responses**:
  - `302 Found` -> `/admin` (on success)
  - `302 Found` -> `/admin/login?warning=1` (if unauthenticated)
  - `400 Bad Request` (`text/plain`): `"Invalid project ID format"`
  - `404 Not Found` (`text/plain`): `"Project not found"`
  - `500 Internal Server Error` (`text/plain`): `"Error deleting project"`

---

## Fallback Handler

Any unmatched route:
- **If unauthenticated**:
  - `Accept: application/json` -> `401 Unauthorized` `{ "error": "You must be logged in as admin to have access" }`
  - Otherwise -> `302 Found` -> `/admin/login?warning=1`
- **If authenticated**:
  - `404 Not Found` (`text/plain`): `"Not found"`
