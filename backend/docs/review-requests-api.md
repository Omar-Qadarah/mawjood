# Mawjood review requests API

Base path is `/api/v1`. Send `Accept: application/json`, with existing Sanctum authentication.

## Submissions

| Method and path | Access | Result |
| --- | --- | --- |
| `POST /pharmacies` | Active customer | `201`, existing pending pharmacy response plus top-level `review_request` |
| `PATCH /pharmacy-operations/pharmacies/{id}` | Active owner of the pharmacy | `201`, pending review acknowledgement |
| `PATCH /pharmacy-operations/pharmacies/{id}/insurance` | Active owner of the pharmacy | `201`, pending pharmacy update |
| `POST /pharmacy-operations/insurance-company-suggestions` | Active owner of the supplied pharmacy | `201`, pending suggestion acknowledgement |

Registration example:

```json
{
  "name_ar": "صيدلية موجود",
  "name_en": "Mawjood Pharmacy",
  "license_no": "LIC-304",
  "address": "Shmeisani",
  "city": "Amman",
  "latitude": 31.95,
  "longitude": 35.93,
  "insurer_ids": [3]
}
```

The existing registration response retains its `data` object. Example additional field:

```json
{
  "review_request": {
    "id": 42,
    "type": "pharmacy_registration",
    "status": "pending",
    "submitted_at": "2026-12-08T10:05:00.000000Z"
  }
}
```

For a pharmacy update, send only editable fields being changed, such as:

```json
{
  "address": "Building 12, Shmeisani",
  "phone": "0792223456",
  "insurer_ids": [3, 5]
}
```

`insurer_ids` means the complete proposed set of active directory insurers. An empty array removes all active insurers upon approval. The dedicated insurance PATCH accepts `{"insurer_ids":[3,5]}` and submits the same review type. Send profile and insurer changes together in the main PATCH if both should be reviewed together. A pharmacy can have one pending update at a time. The existing GET endpoints show approved data.

Suggest an insurance company with `{"pharmacy_id":12,"name":"Example Insurance"}`. Approval creates the directory entry. To associate the new entry with a pharmacy, submit a separate pharmacy update with its insurer ID.

Update and suggestion acknowledgement:

```json
{"data":{"id":43,"type":"pharmacy_update","status":"pending","pharmacy_id":12,"submitted_at":"2026-12-08T10:05:00.000000Z"}}
```

## Admin queue and decision

| Method and path | Input and result |
| --- | --- |
| `GET /admin/review-requests` | `search`, `type`, `status`, `page`, `per_page` (1–100, default 20). Returns `data`, `links`, and `meta`. |
| `GET /admin/review-requests/{id}` | Returns the full review. |
| `POST /admin/review-requests/{id}/approve` | Empty body. Returns the full approved review. |
| `POST /admin/review-requests/{id}/reject` | `{"reason":"The submitted address could not be verified."}`. The trimmed reason is required, with a maximum of 1,000 characters. Returns the full rejected review. |

Types are `pharmacy_registration`, `pharmacy_update`, and `insurance_company`. Statuses are `pending`, `approved`, and `rejected`. Search supports the pharmacy or proposed insurer name, pharmacy license number and numeric request ID.

Example detail response (abbreviated snapshots):

```json
{
  "data": {
    "id": 43,
    "type": "pharmacy_update",
    "status": "approved",
    "pharmacy": {"id": 12, "name_ar": "صيدلية موجود", "name_en": "Mawjood Pharmacy"},
    "submitted_by": 28,
    "submitted_at": "2026-12-08T10:05:00.000000Z",
    "decided_by": 4,
    "decided_at": "2026-12-08T10:20:00.000000Z",
    "rejection_reason": null,
    "approved_data": {"address": "Building 7, Shmeisani"},
    "proposed_data": {"address": "Building 12, Shmeisani"},
    "changed_fields": {
      "address": {"approved": "Building 7, Shmeisani", "proposed": "Building 12, Shmeisani"}
    },
    "current_approved_data": {"address": "Building 12, Shmeisani"},
    "insurance_company_id": null
  }
}
```

`approved_data` is the submission-time baseline. `current_approved_data` reflects current records, and is null for a registration or insurer suggestion that has not been approved. The insurance-company ID appears after insurer approval. Initial submission endpoints return an acknowledgement. Owners can read their pharmacy's status and rejection reason using the owner routes below; the admin API includes the decision actor.

The existing `POST /admin/pharmacies/{id}/approve` also decides a tracked registration, with its existing `204` response. Use either approval route for a tracked registration.

## Owner follow-up and revisions

An active owner can list and view review requests for a pharmacy where they have an active owner membership, including pending registrations. Use the existing authenticated owner pharmacy list to obtain pharmacy IDs.

| Method and path | Result |
| --- | --- |
| `GET /pharmacy-operations/pharmacies/{pharmacy}/review-requests` | Paginated `data`, `links` and `meta`; optional `type`, `status`, `page`, `per_page` (1–100, default 20). |
| `GET /pharmacy-operations/pharmacies/{pharmacy}/review-requests/{id}` | Status, rejection reason, dates, proposal and revision links for the selected version. |
| `POST /pharmacy-operations/pharmacies/{pharmacy}/review-requests/{id}/resubmit` | Accepts changed fields for the rejected version. Returns `201` with the new pending version. |

Send only the corrected fields. For a pharmacy update, e.g. `{"address":"Building 12, Shmeisani"}`. For a registration, e.g. `{"license_no":"LIC-305"}`. For an insurer suggestion, e.g. `{"name":"Example Legal Insurance Name"}`. The remaining proposed changes carry forward. A revised pharmacy update compares the proposal with the current approved pharmacy data. A registration revision keeps the same pharmacy ID.

Example response from the detail endpoint for a rejected version with a subsequent revision:

```json
{
  "data": {
    "id": 43,
    "pharmacy_id": 12,
    "type": "pharmacy_update",
    "status": "rejected",
    "submitted_at": "2026-12-08T10:05:00.000000Z",
    "decided_at": "2026-12-08T10:20:00.000000Z",
    "rejection_reason": "Verify the street number.",
    "revision_of_id": null,
    "next_revision_id": 44,
    "can_resubmit": false,
    "insurance_company_id": null,
    "proposed_data": {"address": "Building 7, Shmeisani"}
  }
}
```

The resubmit response uses the same shape and sets `revision_of_id` to the prior version. Follow the version links to display its history. Each rejected version can create one direct successor. A pending or approved version, a version with a successor, or a conflicting pending submission returns `409`. A resubmission with no changes or invalid data returns `422`. Lack of an active owner membership returns `403`; a request ID outside the specified pharmacy returns `404`.

## Error handling

| HTTP status | What the frontend should handle |
| --- | --- |
| `401` | Session missing or expired. |
| `403` | Role or pharmacy ownership does not allow the action. |
| `404` | Resource ID does not exist. |
| `409` | Equivalent request pending, request already decided, insurer already exists, or approved data changed before a decision. Refresh the admin detail or queue. |
| `422` | Invalid input, unavailable insurer in a submission, empty change or missing rejection reason. Display field errors. |

Examples:

```json
{"message":"A decision already exists for this request."}
```

```json
{"message":"The reason field is required.","errors":{"reason":["The reason field is required."]}}
```
