# ADR-0006 — Custom chatbot engine

Status: Accepted

## Context

The project needs bilingual answers with local control over corpus and ranking.

## Decision

Build a lexical retrieval engine and grounded response composition inside the repo.

## Alternatives

A local generative model or external chatbot service.

## Advantages

Traceable answers, controlled corpus and measurable ranking.

## Disadvantages

Coverage depends on corpus quality and language processing.

## Consequences

Maintain bilingual fixtures and explicit confidence and fallback policies.

## Conditions for revisiting the decision

Held-out results expose a persistent quality gap and local alternatives meet research criteria.
