# Admin Panel

**Status: reserved. Not a workspace package yet.**

## Planned shape

A browser application for owners and head office: menu and pricing management,
staff and permissions, tax configuration, receipt branding, and cross-site
reporting.

## How it plugs into the existing architecture

- Unlike the POS, this app is **online-only by design** — it is an
  administrative tool, not an operational one, so a network dependency is
  acceptable here and nowhere else in the platform.
- Reads and writes through `@rms/backend`; it never touches a till directly.
- Renders receipt previews using `@rms/receipt-templates`, which is precisely
  why receipt layout is a shared package rather than POS-internal code.

## Constraint it must respect

Configuration changes made here reach a till asynchronously. Nothing in the POS
order path may block waiting for fresh configuration — the till always operates
on its last known-good local settings snapshot.
