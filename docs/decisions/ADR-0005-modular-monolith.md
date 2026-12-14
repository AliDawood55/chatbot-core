# ADR-0005 — Modular monolith

Status: Accepted

## Context

Business boundaries are known but ownership and scaling patterns are still evolving.

## Decision

Run business modules within one backend deployable, with explicit module interfaces.

## Alternatives

Microservices or one unpartitioned service.

## Advantages

Straightforward operations and local transactions.

## Disadvantages

Modules share process resources and deployment cadence.

## Consequences

Enforce module ownership, document call directions and measure saturation.

## Conditions for revisiting the decision

A module has stable contracts and demonstrated independent scaling or isolation needs.
