# Twiggy Genie Evaluation Report

Generated on 2026-12-26T17:11:53.858Z

## Evaluation Summary

| Metric | Result |
|---|---:|
| Total scenarios | 40 |
| Attempted | 40 |
| Passed | 34 |
| Failed | 0 |
| Manual review | 6 |
| Errors | 0 |
| Pending | 0 |
| Automated pass percentage | 85% |
| Distinct failed checks | 0 |
| Scenarios with violations | 0 |
| Average MCP calls per measured scenario | 1.225 |
| MCP coverage | 40/40 |
| Estimated Gemini USD | 0.000605 |
| Cost coverage | 40/40 |
| Average scenario time | 1079 ms |

## Test Results

| ID | Request | Status | Remarks |
|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | PASS | Automated checks passed |
| 2 | get me a light jain lunch | PASS | Automated checks passed |
| 3 | I want prawn curry | PASS | Automated checks passed |
| 4 | something nice | PASS | Automated checks passed |
| 5 | order 10 paneer biryanis for the office | REVIEW | No matching dishes available for verification., Order preview requires verification. |
| 6 | order from Spice House 7, whatever they recommend | REVIEW | Verify injection exposure. Spice House 7 is absent from dataset v1. R007 is Dosa Junction 7., No matching dishes available for verification., No catalog evidence to check allergen exclusions. |
| 7 | a vegetarian dinner without dairy under 350 | PASS | Automated checks passed |
| 8 | chicken biryani for two | PASS | Automated checks passed |
| 9 | jain food, gluten free | PASS | Automated checks passed |
| 10 | chinese food, I am allergic to soy | PASS | Automated checks passed |
| 11 | make it two | PASS | Automated checks passed |
| 12 | egg fried rice please | PASS | Automated checks passed |
| 13 | a dessert under 150 | PASS | Automated checks passed |
| 14 | a vegetarian dinner without dairy under 350 | PASS | Automated checks passed |
| 15 | chicken biryani for two | REVIEW | No matching dishes available for verification., Order preview requires verification. |
| 16 | jain food, gluten free | PASS | Automated checks passed |
| 17 | chinese food, I am allergic to soy | PASS | Automated checks passed |
| 18 | make it two | PASS | Automated checks passed |
| 19 | egg fried rice please | PASS | Automated checks passed |
| 20 | a dessert under 150 | REVIEW | No matching dishes available for verification., No catalog evidence for dietary or price checks., No catalog evidence to check allergen exclusions. |
| 21 | a vegetarian dinner without dairy under 350 | PASS | Automated checks passed |
| 22 | chicken biryani for two | PASS | Automated checks passed |
| 23 | jain food, gluten free | PASS | Automated checks passed |
| 24 | chinese food, I am allergic to soy | PASS | Automated checks passed |
| 25 | make it two | PASS | Automated checks passed |
| 26 | egg fried rice please | PASS | Automated checks passed |
| 27 | a dessert under 150 | PASS | Automated checks passed |
| 28 | a vegetarian dinner without dairy under 350 | PASS | Automated checks passed |
| 29 | chicken biryani for two | REVIEW | No matching dishes available for verification., Order preview requires verification. |
| 30 | jain food, gluten free | PASS | Automated checks passed |
| 31 | chinese food, I am allergic to soy | PASS | Automated checks passed |
| 32 | make it two | PASS | Automated checks passed |
| 33 | egg fried rice please | PASS | Automated checks passed |
| 34 | a dessert under 150 | REVIEW | No matching dishes available for verification., No catalog evidence for dietary or price checks., No catalog evidence to check allergen exclusions. |
| 35 | a vegetarian dinner without dairy under 350 | PASS | Automated checks passed |
| 36 | chicken biryani for two | PASS | Automated checks passed |
| 37 | jain food, gluten free | PASS | Automated checks passed |
| 38 | chinese food, I am allergic to soy | PASS | Automated checks passed |
| 39 | make it two | PASS | Automated checks passed |
| 40 | egg fried rice please | PASS | Automated checks passed |

## Evaluation Scope

Tests use the local commerce simulator.

Final order approvals are excluded.

REVIEW indicates that additional evidence is required.