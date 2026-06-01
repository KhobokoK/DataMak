// ============================================
// DataMak Technologies | Lesotho Address Helpers
// Shared district and postcode data for forms
// ============================================

const LESOTHO_DISTRICT_CODES = {
    Maseru: '100',
    Berea: '200',
    Leribe: '300',
    'Butha-Buthe': '560',
    Mokhotlong: '720',
    Mafeteng: '900',
    'Thaba-Tseka': '950',
    "Mohale's Hoek": '960',
    "Qacha's Nek": '980',
    Quthing: '990'
};

const LESOTHO_DISTRICTS = Object.keys(LESOTHO_DISTRICT_CODES);

const getDistrictPostcode = (district) => LESOTHO_DISTRICT_CODES[district] || '';

const isValidDistrictPostcode = (district, postcode) => {
    const expected = getDistrictPostcode(district);
    if (!expected) return false;
    return String(postcode || '').trim() === expected;
};

export {
    LESOTHO_DISTRICT_CODES,
    LESOTHO_DISTRICTS,
    getDistrictPostcode,
    isValidDistrictPostcode
};
