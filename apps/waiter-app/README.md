# Waiter Tablet App

**Status: reserved. Not a workspace package yet.**

## Planned shape

A tablet application for table-side ordering: floor plan, table state, course
management, and order submission to the till.

## How it plugs into the existing architecture

- Shares `@rms/shared-types` for order contracts and `@rms/shared-utils` for id
  and timestamp generation — so an order created on a tablet is byte-compatible
  with one created on the till.
- Talks to the POS over the LAN by default. The till is the authority; the
  tablet is a remote input device with its own local queue.
- Generates UUIDv7 ids locally, so a waiter can keep taking orders in a WiFi
  dead spot and the tablet reconciles when it reconnects.

## Constraint inherited from the POS

Offline-tolerant by the same rule as the till: a dropped WiFi connection must
degrade to local queueing, never to a blocked UI or a lost order.
