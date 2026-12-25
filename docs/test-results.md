# Milestone A evidence

Node 24.18 on Windows. Run npm test. Local coverage includes four scheduling phrases, invalid slots and IST boundaries, confirmation, changed mind, duplicate confirmation, lost response, unverified booking, key rejection, path validation, local STOP and stale proposals across sessions. HTTP tests substitute the TMS. Adapter fixtures are provisional.

The official docs loaded, but POST /v1/sandbox/tenants repeatedly returned HTTP 500 INTERNAL. No usable tenant key was returned. Next verify live NDR response fields, capture a baseline timeline, request and confirm one valid slot through the evaluator endpoints, then compare an independent shipment GET with the baseline. Require exactly one new matching action. No live booking or model accuracy claim.
