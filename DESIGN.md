# Design direction

## Design read

Internal service operations portal for employees and service teams. The interface should feel orderly, precise, and responsive during daily ticket work.

**Dials:** ENERGY 2 / RHYTHM 2 / MOTION 1.

## Identity and mood

- Identity: service work organized around a visible queue, ownership, and time commitments.
- Personality: composed, capable, direct, and considerate.
- Mood: focused and legible through a full workday.
- Direction: task first. Put the ticket queue and its next action ahead of decorative summaries.

## Palette

| Role | Color | Use |
|---|---|---|
| Canvas | `#F6F5F1` | Main page background |
| Surface | `#FFFFFF` | Ticket work area and forms |
| Ink | `#24313D` | Primary text |
| Blue accent | `#245EA8` | Primary action, selected navigation, keyboard focus |
| Amber | `#9A5B11` | SLA approaching its target |
| Red | `#A83D3D` | SLA target missed |
| Slate | `#59646A` | Completed status and secondary information |

Status always uses a text label and icon with its color. The blue accent marks interaction and active context. It is not used as decoration across every component.

## Typography and structure

- IBM Plex Sans for interface text and ticket descriptions.
- Tabular numerals for target times and ticket identifiers.
- A queue table is the primary agent workspace. Ticket detail pairs the conversation and history with ownership and SLA context.
- On narrow screens, navigation becomes a labeled drawer and ticket rows preserve horizontal access to their key fields.
- A thin route line with status nodes appears in the ticket history to show service progression.

## Copy and content

- Write in Indonesian using direct labels and clear next steps.
- Show sample records only under the visible preview label.
- Never invent company statistics, customer quotes, policies, or service guarantees.
- Explain when a ticket is waiting on the employee and whether an SLA clock is paused.

## Motion and accessibility

- Motion is brief and only explains a panel opening or a state change.
- Respect `prefers-reduced-motion`.
- Keep keyboard focus visible, controls labeled, and status meaning available without color.
- Aim for WCAG AA text contrast and accessible names for icon controls.
