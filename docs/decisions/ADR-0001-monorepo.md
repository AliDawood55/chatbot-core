# ADR-0001 — npm workspace monorepo

Status: Accepted

## Context

The browser, API and retrieval engine share contracts and release milestones.

## Decision

Use one private Git repository with npm workspaces.

## Alternatives

Independent repositories or a third-party monorepo manager.

## Advantages

Atomic contract changes and one dependency graph.

## Disadvantages

Coupled repository access and potentially broader CI runs.

## Consequences

Keep each workspace private and enforce dependency boundaries in reviews.

## Conditions for revisiting the decision

Access segregation or independently owned release cycles become necessary.
