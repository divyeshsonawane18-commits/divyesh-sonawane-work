# TrainMap India

Public beta · Product walkthrough · December 2026

How do you tell a passenger where a train is when the last report is already several minutes old? Follow the map from a train search to a labelled position.

[Explore the interactive architecture](https://divyeshsonawane18-commits.github.io/divyesh-sonawane-work/portfolio/architecture/#trainmap) · [Open TrainMap India](https://trainmapindia.com/)

## Example journey

A report places a train at a station at 10:05. At 10:12 that observation is seven minutes old. Any later position inferred along the route is an estimate.

## What I prioritised

I kept exploration open to guests and separated saving from browsing. That lets a passenger check one train without creating an account.

## From RailScope to TrainMap

RailScope documents the earlier radar implementation. This map follows the passenger experience in TrainMap India. Coverage varies by service.

## Walkthrough

Train search → Train selection → Status report → Report age → Position label → Map and details

### Train search

A traveller searches for a train or browses the map as a guest.

### Train selection

Select a service to inspect. A train number alone can refer to departures on different days.

### Status report

The available railway report gives the map a place and a time to work from. Reports may be delayed or missing.

### Map and details

The passenger can inspect the marker and its position type before deciding how much to rely on it.

### Position label

A reported location describes a past observation. An estimate describes where the service may be between observations. Neither is a continuous GPS fix.

### Report age

Compare the report time with the viewing time. A screen refresh does not make an old observation new.

### Saved trains

Saving a train is a separate, signed-in action. Guests can keep browsing without an account.

This is a product design walkthrough. Application source and operational data are outside its scope.
