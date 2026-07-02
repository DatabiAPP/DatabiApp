# 📮 Postman Testing Guide — Databi Server

This guide shows you how to test all endpoints in Postman, with authentication and examples.

---

## Setup

### 1. Install Postman

Download from https://www.postman.com/downloads/

### 2. Create a New Collection

- Open Postman
- Click **Collections** (left sidebar)
- Click **+ Create** → **Collection**
- Name it: `Databi Server`
- Save

### 3. Set Up Environment Variables

Postman environments let you use `{{baseUrl}}` instead of hardcoding URLs.

**Create an environment:**

1. Click **Environments** (left sidebar)
2. Click **+** to create a new environment
3. Name it: `Local Dev`
4. Add these variables:

| Variable        | Value                                                     | Type     |
| --------------- | --------------------------------------------------------- | -------- |
| `baseUrl`       | `http://localhost:3001`                                   | `string` |
| `sessionCookie` | _(leave empty — will auto-populate)_                      | `string` |
| `companyId`     | _(leave empty — will fill after creating a company)_      | `string` |
| `externalDbId`  | _(leave empty — will fill after creating an external DB)_ | `string` |

Click **Save**.

### 4. Select the Environment

At the top of Postman, click the environment dropdown and select **Local Dev**.

---

## Testing Workflow

### Pre-Step: Start the Server

Make sure the server is running:

```bash
npm run dev
```

You should see:

```
Server listening on port 3001
Conexión a MongoDB exitosa
```

---

## Test Cases by Domain

### 🔐 Authentication — `/auth`

#### 1. Register a New User

Creates a company + business + user in one transaction.

```
POST {{baseUrl}}/auth/register
```

**Headers:**

```
Content-Type: application/json
```

**Body (JSON):**

```json
{
  "businessName": "My Test Company",
  "companyType": 1,
  "email": "test@example.com",
  "password": "SecurePassword123!"
}
```

**Expected Response:** `201 Created`

```json
{
  "id": "user-id",
  "name": "test@example.com",
  "email": "test@example.com",
  "companyIds": ["company-id"],
  "roles": ["admin"],
  "session": {
    "userId": "user-id",
    "companyIds": ["company-id"],
    "expiresAt": "2026-06-30T..."
  }
}
```

**After this request:**

- A cookie `databi_session` will be set automatically
- Postman stores it in your environment for subsequent requests
- Copy the `company-id` and set `{{companyId}}` in your environment

---

#### 2. Get Current Session

```
GET {{baseUrl}}/auth/session
```

**Headers:** (none needed — cookie sent automatically)

**Expected Response:** `200 OK` — returns current session if valid, or `null` if expired.

---

#### 3. Login (Local)

If you already have a user account:

```
POST {{baseUrl}}/auth/login
```

**Headers:**

```
Content-Type: application/json
```

**Body:**

```json
{
  "email": "test@example.com",
  "password": "SecurePassword123!"
}
```

**Expected Response:** `200 OK` + session cookie set.

---

#### 4. Logout

```
POST {{baseUrl}}/auth/logout
```

**Headers:** (none needed)

**Expected Response:** `200 OK`

```json
{
  "ok": true
}
```

---

### 🌍 Geographic Data — `/geo`

#### 1. Get All Provinces

```
GET {{baseUrl}}/geo/provincias
```

**Expected Response:** `200 OK`

```json
[
  {
    "id": 1,
    "nombre": "San José"
  },
  {
    "id": 2,
    "nombre": "Alajuela"
  },
  ...
]
```

---

#### 2. Get Cantons by Province

```
GET {{baseUrl}}/geo/provincias/1/cantones
```

Replace `1` with a province ID from the previous response.

**Expected Response:** `200 OK`

```json
[
  {
    "id": 1,
    "idProvincia": 1,
    "nombre": "San José"
  },
  ...
]
```

---

#### 3. Get Districts by Canton

```
GET {{baseUrl}}/geo/cantones/1/distritos
```

Replace `1` with a canton ID.

**Expected Response:** `200 OK`

```json
[
  {
    "id": 1,
    "idCanton": 1,
    "nombre": "Carmen"
  },
  ...
]
```

---

### 🏢 Companies — `/companies`

#### 1. Create a Company

```
POST {{baseUrl}}/companies
```

**Headers:**

```
Content-Type: application/json
```

**Body:**

```json
{
  "name": "Acme Corporation"
}
```

**Expected Response:** `201 Created`

```json
{
  "id": "company-id-123",
  "name": "Acme Corporation",
  "businesses": [],
  "externalDbs": []
}
```

Copy the `id` → set `{{companyId}}` in environment.

---

#### 2. Get Company by ID

```
GET {{baseUrl}}/companies/{{companyId}}
```

**Expected Response:** `200 OK` — returns full company with all nested data.

---

#### 3. Update Company

```
PUT {{baseUrl}}/companies/{{companyId}}
```

**Headers:**

```
Content-Type: application/json
```

**Body:**

```json
{
  "name": "Acme Corporation - Updated"
}
```

**Expected Response:** `200 OK` — updated company.

---

#### 4. Add a Business to Company

```
POST {{baseUrl}}/companies/{{companyId}}/businesses
```

**Headers:**

```
Content-Type: application/json
```

**Body:**

```json
{
  "name": "Accounting Department",
  "companyType": 1,
  "economicActivity": "Financial Services",
  "phone": "2222-3333",
  "idNumber": "3-101-123456",
  "geo": {
    "provinceId": 1,
    "cantonId": 1,
    "districtId": 1
  }
}
```

**Expected Response:** `201 Created` — business added to company.

---

#### 5. Get Businesses for Company

```
GET {{baseUrl}}/companies/{{companyId}}/businesses
```

**Expected Response:** `200 OK` — array of businesses.

---

### 🗄️ External Databases — `/external-dbs`

#### 1. Create an External Database (Simple)

Creates just the database config without tables.

```
POST {{baseUrl}}/external-dbs
```

**Headers:**

```
Content-Type: application/json
```

**Body:**

```json
{
  "name": "QuickBooks Desktop - Main",
  "typeOfOrigin": "quickbooks_desktop",
  "endpointUrl": "http://localhost:8080",
  "auth": {
    "type": "token",
    "token": "my-secret-token"
  }
}
```

**Expected Response:** `201 Created`

```json
{
  "id": "external-db-id-123",
  "name": "QuickBooks Desktop - Main",
  "typeOfOrigin": "quickbooks_desktop",
  "endpointUrl": "http://localhost:8080", // encrypted in DB
  "tables": [],
  "status": "active"
}
```

Copy the `id` → set `{{externalDbId}}` in environment.

---

#### 2. Create External DB with Tables (Transaction)

```
POST {{baseUrl}}/external-dbs/full
```

**Headers:**

```
Content-Type: application/json
```

**Body:**

```json
{
  "name": "QuickBooks with Customers",
  "typeOfOrigin": "quickbooks_desktop",
  "endpointUrl": "http://localhost:8080",
  "auth": {
    "type": "token",
    "token": "secret-token"
  },
  "tables": [
    {
      "name": "Customers",
      "params": [
        {
          "name": "customer_id",
          "type": "string",
          "isKey": true
        },
        {
          "name": "customer_name",
          "type": "string",
          "alias": "Full Name"
        },
        {
          "name": "email",
          "type": "string"
        }
      ]
    },
    {
      "name": "Invoices",
      "params": [
        {
          "name": "invoice_id",
          "type": "string",
          "isKey": true
        },
        {
          "name": "customer_id",
          "type": "string"
        },
        {
          "name": "amount",
          "type": "number"
        },
        {
          "name": "date",
          "type": "date"
        }
      ]
    }
  ]
}
```

**Expected Response:** `201 Created` — database + tables created, sync scheduled.

---

#### 3. Get External DB by ID

```
GET {{baseUrl}}/external-dbs/{{externalDbId}}
```

**Expected Response:** `200 OK` — returns the DB with all tables.

---

#### 4. Add a Table to External DB

```
POST {{baseUrl}}/external-dbs/{{externalDbId}}/tables
```

**Headers:**

```
Content-Type: application/json
```

**Body:**

```json
{
  "name": "Products",
  "params": [
    {
      "name": "product_id",
      "type": "string",
      "isKey": true
    },
    {
      "name": "product_name",
      "type": "string"
    },
    {
      "name": "price",
      "type": "number"
    }
  ]
}
```

**Expected Response:** `201 Created`.

---

#### 5. Update a Table

```
PUT {{baseUrl}}/external-dbs/{{externalDbId}}/tables/Customers
```

Replace `Customers` with the actual table name.

**Headers:**

```
Content-Type: application/json
```

**Body:**

```json
{
  "name": "Customers",
  "params": [
    {
      "name": "customer_id",
      "type": "string",
      "isKey": true
    },
    {
      "name": "customer_name",
      "type": "string"
    },
    {
      "name": "email",
      "type": "string"
    },
    {
      "name": "phone",
      "type": "string"
    }
  ]
}
```

**Expected Response:** `200 OK`.

---

#### 6. Ping External DB URL

Test if an external database endpoint is reachable.

```
GET {{baseUrl}}/external-dbs/pingByDbURL?endpointUrl=http://localhost:8080&token=my-token
```

**Expected Response:** `200 OK`

```json
{
  "ok": true
}
```

or `200 OK` with `{ "ok": false }` if unreachable.

---

### 📊 Table Data — `/table-data`

#### 1. Get Table Data (Paginated)

Retrieves data from a synced table with pagination, filtering, and sorting.

```
GET {{baseUrl}}/table-data/{{externalDbId}}/Customers?page=1&limit=20&sortBy=customer_name&sortOrder=asc
```

**Query Parameters:**
| Param | Type | Default | Example |
|---|---|---|---|
| `page` | number | 1 | `1` |
| `limit` | number | 50 | `20` |
| `sortBy` | string | (none) | `customer_name` |
| `sortOrder` | asc\|desc | asc | `desc` |
| `search` | string | (none) | `John` |
| `searchColumns` | string[] | (all) | `customer_name,email` |

**Expected Response:** `200 OK`

```json
{
  "data": [
    {
      "customer_id": "CUST001",
      "customer_name": "John Doe",
      "email": "john@example.com"
    },
    {
      "customer_id": "CUST002",
      "customer_name": "Jane Smith",
      "email": "jane@example.com"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 150,
    "pages": 8
  }
}
```

---

#### 2. Get Table Schema

Returns the column definitions (types, aliases, etc.).

```
GET {{baseUrl}}/table-data/{{externalDbId}}/Customers/schema
```

**Expected Response:** `200 OK`

```json
{
  "columns": [
    {
      "name": "customer_id",
      "type": "string",
      "alias": null,
      "isKey": true
    },
    {
      "name": "customer_name",
      "type": "string",
      "alias": "Full Name",
      "isKey": false
    }
  ]
}
```

---

#### 3. Get Table Columns (Simple)

```
GET {{baseUrl}}/table-data/{{externalDbId}}/Customers/columns
```

**Expected Response:** `200 OK`

```json
{
  "columns": ["customer_id", "customer_name", "email"]
}
```

---

## Tips & Tricks

### 1. Automatically Capture Cookies

Postman stores cookies automatically when `Set-Cookie` headers are received. To verify:

1. Go to **Cookies** (bottom of Postman)
2. Click on `http://localhost:3001`
3. You should see `databi_session` cookie

If you need to test without cookies, use **Clear Cookies** to reset.

---

### 2. Use Pre-request Scripts to Auto-populate Variables

In a request, click **Pre-request Script** tab:

```javascript
// Auto-set externalDbId from previous response
pm.test('Extract IDs', function () {
  if (pm.response.code === 201) {
    const json = pm.response.json();
    if (json.id) {
      pm.environment.set('externalDbId', json.id);
      console.log('Set externalDbId:', json.id);
    }
  }
});
```

---

### 3. Test with Search Filters

```
GET {{baseUrl}}/table-data/{{externalDbId}}/Customers?search=John&sortBy=customer_name&sortOrder=asc
```

---

### 4. Check Error Handling

Send invalid data to see error responses:

```
POST {{baseUrl}}/companies
Content-Type: application/json

{}  // Missing required "name" field
```

**Expected Response:** `400 Bad Request`

```json
{
  "error": "El nombre de la compañía es requerido"
}
```

---

### 5. Export Postman Collection

To share your test suite with teammates:

1. Right-click your collection
2. **Export**
3. Choose format (JSON recommended)
4. Save and share

---

## Common Issues

| Issue                        | Solution                                                                      |
| ---------------------------- | ----------------------------------------------------------------------------- |
| **"Cannot GET /..."**        | Server not running. Run `npm run dev`                                         |
| **"Cookie not being saved"** | Check Postman settings: **Settings** → **Cookies** → enabled                  |
| **"401 Unauthorized"**       | Session expired. Login again with `/auth/register` or `/auth/login`           |
| **"Encryption key error"**   | Your `.env` ENCRYPTION_KEY is invalid. Regenerate with `openssl rand -hex 32` |
| **MongoDB connection error** | MongoDB not running. Start with `docker run -d -p 27017:27017 mongo:latest`   |

---

## Testing Checklist

- [ ] **GET /geo/provincias** — public endpoint works
- [ ] **POST /auth/register** — create user, session cookie saved
- [ ] **GET /auth/session** — session persists
- [ ] **POST /companies** — create company (requires auth)
- [ ] **POST /external-dbs/full** — create DB with tables
- [ ] **GET /table-data/...** — retrieve synced data
- [ ] **POST /auth/logout** — session cleared
- [ ] **GET /auth/session** — returns null after logout

---

## Next Steps

1. **Automate with Tests** — Add test scripts to requests for CI/CD
2. **Monitor Performance** — Check response times for large table queries
3. **Load Testing** — Use Postman's Collection Runner for bulk requests
4. **Share** — Export collection and share with team

Happy testing! 🚀
