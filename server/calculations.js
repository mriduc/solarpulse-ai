export function deviationPct(expected,actual){const e=Number(expected);if(!Number.isFinite(e)||e<=0)return null;return Math.max(0,(e-Number(actual))/e*100)}
export function classifyDeviation(expected,actual,thresholds={warning:5,critical:10}){const deviation=deviationPct(expected,actual);if(deviation===null)return 'missing';if(deviation>thresholds.critical)return 'critical';if(deviation>thresholds.warning)return 'warning';return 'normal'}
export function energyShortfall(expected,actual){return Math.max(Number(expected||0)-Number(actual||0),0)}
export function estimatedRevenueLoss(expected,actual,tariff){return energyShortfall(expected,actual)*Number(tariff||0)}
