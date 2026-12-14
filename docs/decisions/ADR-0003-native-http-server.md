# ADR-0003 — Native HTTP server

Status: Accepted

## Context

The API needs REST, middleware and later SSE with direct lifecycle control.

## Decision

Use node:http with project-owned routing and middleware.

## Alternatives

A lightweight routing library or a framework.

## Advantages

Small runtime dependency surface and explicit lifecycle control.

## Disadvantages

The project owns parsing, timeouts, routing and error normalization.

## Consequences

Test limits, middleware order, cancellation and error paths.

## Conditions for revisiting the decision

Maintenance or security evidence warrants reviewing the native-only constraint.
