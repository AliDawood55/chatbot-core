# ADR-0002 — Node.js for the backend

Status: Accepted

## Context

The initial workload centers on I/O and a shared TypeScript skill set.

## Decision

Use Node.js LTS and strict TypeScript. Reserve Rust for profiled hotspots.

## Alternatives

Rust backend or a split runtime from day one.

## Advantages

One language across workspaces and mature native I/O.

## Disadvantages

CPU-bound ranking can block the event loop.

## Consequences

Measure event-loop delay and CPU before considering worker isolation or native modules.

## Conditions for revisiting the decision

Benchmarks demonstrate a sustained bottleneck with a measurable Rust benefit.
