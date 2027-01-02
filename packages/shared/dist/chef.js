export const isChef = (service) => service?.type === 'activity' && service.details?.outing?.kind === 'private_chef';
/** The chef of a house, not one who travels. */
export const isHouseChef = (service) => isChef(service) && service?.details?.house === true;
/** Whether this chef can cook where he sleeps. `bed` is null when he booked the place himself. */
export const chefServes = (chef, bed) => isHouseChef(chef) ? bed?.partnerId === chef.partnerId : bed?.stayKind !== 'hotel';
/** How often he wants one: a single dinner, or every evening he can have it. */
export const CHEF_EVENINGS = ['one', 'all'];
