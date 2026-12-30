---
name: app-audit
description: Run an on-demand defensive security audit of the existing DATABI application, either across an agreed scope or for a named surface such as RBAC, sessions, exports, or tenant isolation.
---

# Application Security Audit

Run only when requested. Reuse the [security assurance spec](../../../docs/features/2026-12-29-application-security-assurance/requerimientos.md), [OWASP reference](../cybersecurity-code-audit/references/owasp.md), and [review evidence and severity rules](../cybersecurity-code-audit/SKILL.md). Unlike a change review, this audit starts from the existing application's security boundaries rather than a diff.

1. Record the revision, agreed surfaces, environment and exclusions. Start the initial baseline with the RBAC facade, organization/company isolation, sessions, endpoint governance, and exports. Expand only within the agreed scope.
2. Inventory entry points using the endpoint manifest, plus in-scope background jobs, cache access and storage consumers. Trace persisted resource ownership, authorized context and sink constraints; check actual enforcement, not just manifest declarations. Treat missing context as unverified, not as proof of a defect.
3. Perform defensive code and configuration inspection and execute existing, relevant isolated regression suites with synthetic data. Record commands, outcomes, verified controls and gaps. Do not use production or third-party systems, perform live probing, create exploit scripts, or automate offensive activity. Do not change application code, permissions, or CI during the audit without separate approval.
4. Deliver a redacted report with scope, verified controls, evidence, gaps and prioritized remediation. Separate confirmed findings from unverified observations; for confirmed findings include file/line, impact, minimal fix and intended regression assertion. A clean result covers only the inspected surfaces. Never include credentials, customer data or reproduction payloads.
