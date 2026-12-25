# Dellivery pilot discovery

The 40-person Gurugram desk calls from a spreadsheet and reaches about 35% of customers. A late call can miss the courier's return cutoff, costing the brand ₹150–200. Customers need an understandable choice in their language. Agents need a queue they can take over, and managers need verified outcomes and costs.

The v1.1 feed contains 757 unreachable and 270 future-delivery cases among 2,000 failures. Scheduling first addresses 1,027 potential conversations. The remaining 462 address, 245 COD and 266 refusal cases need separate handling.

## Four-week targets
Measure first contact within 30 minutes across all failures, returns below 24% of pilot shipments from 31%, successful deliveries above 70% of completed reattempts, and median time from failure to resolution below two hours. Divide operating spend by distinct rescued shipments and investigate costs above ₹10. Report confirmed interventions separately from actual deliveries. The failure feed alone cannot establish fleet-wide return rates.

## Scope and risks
Pilot multilingual web chat, one reminder, human takeover, confirmed slot/address/payment changes, returns and opt-out in the sandbox. Exclude real messaging, payment collection, incentives and production dispatch. Poll to recover missed events. Persist action identity before writing because an unanswered request may already have booked a driver. Suppress STOP immediately and isolate customer data from external models and logs.
