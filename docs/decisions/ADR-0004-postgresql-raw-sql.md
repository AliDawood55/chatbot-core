# ADR-0004 — PostgreSQL and raw SQL

Status: Accepted

## Context

The application needs durable ownership, transactions and lexical search.

## Decision

Use PostgreSQL through pg, parameterized SQL and a custom migration runner.

## Alternatives

An ORM, an embedded database or a separate search service.

## Advantages

Direct access to constraints, transactions and FTS.

## Disadvantages

Maintainers own query mapping and migration correctness.

## Consequences

Apply the migration protocol and exercise real PostgreSQL in integration tests.

## Conditions for revisiting the decision

Measured search or database operational needs exceed the current design.
