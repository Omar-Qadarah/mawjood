export const sections = [
    [['بيانات العبوة','Package details'], [
        ['name_en','اسم المنتج بالإنجليزية','English product name',200,true],
        ['name_ar','اسم المنتج بالعربية','Arabic product name',200],
        ['generic_name_en','الاسم العلمي بالإنجليزية','English generic name',200,true],
        ['generic_name_ar','الاسم العلمي بالعربية','Arabic generic name',200],
        ['brand_name','العلامة التجارية','Brand',150],
        ['manufacturer_name','الشركة المصنّعة','Manufacturer',150,true],
        ['dosage_form','الشكل الدوائي','Dosage form','form',true],
        ['route','طريقة الإعطاء','Route',40,true],
        ['pack_size','حجم العبوة','Package size','positive',true],
        ['pack_unit','وحدة العبوة','Package unit',30,true],
        ['dispensing_class','تصنيف الصرف','Dispensing class',30,true],
        ['catalog_status','حالة الإدراج','Catalog status','status',true],
    ]],
    [['الباركود والسعر','Barcode and price'], [
        ['barcode','الرمز الشريطي','Barcode',64],
        ['official_price','السعر الرسمي','Official price','amount'],
        ['currency','العملة','Currency',3,true],
    ]],
    [['بيانات التسجيل الرسمية','Official registration details'], [
        ['jfda_registration_no','رقم التسجيل لدى المؤسسة','JFDA registration number',100],
        ['registration_status','حالة التسجيل','Registration status',30],
        ['registration_expiry','تاريخ انتهاء التسجيل','Registration expiry','date'],
        ['official_price_effective_date','تاريخ سريان السعر','Price effective date','date'],
    ], true],
];
export const dosageForms = ['tablet','chewable tablet','capsule','liquid','suspension','solution','syrup','drops','nasal spray','inhaler','spray','cream','gel','ointment','shampoo','lozenge','injection','suppository','other'];
export const componentFields = [
    ['strength_value','قيمة التركيز','Strength value',true,true],
    ['strength_unit','وحدة التركيز','Strength unit',false,true],
    ['per_value','الكمية المرجعية','Reference amount',true,false],
    ['per_unit','وحدة الكمية المرجعية','Reference unit',false,false],
];

export function startingFields(item) {
    return Object.fromEntries(sections.flatMap(([, fields]) => fields.map(([key]) => {
        const value = item?.[key] ?? ({ currency: 'JOD', catalog_status: 'listed' })[key] ?? '';
        return [key, value];
    })));
}

export function medicinePayload(fields, ingredients, photo, editing) {
    const data = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, String(value).trim() || null]));
    data.currency = data.currency?.toUpperCase();
    data.ingredients = ingredients.map(({ ingredient, values }) => ({
        active_ingredient_id: ingredient?.id ?? null,
        ...Object.fromEntries(componentFields.map(([key]) => [key, String(values[key] ?? '').trim() || null])),
    }));
    if (!photo.file) return photo.removed ? { ...data, remove_package_photo: true } : data;

    const form = new FormData();
    if (editing) form.append('_method', 'PATCH');
    for (const [key, value] of Object.entries(data)) {
        if (key !== 'ingredients') form.append(key, value ?? '');
    }
    data.ingredients.forEach((entry, index) => {
        for (const [key, value] of Object.entries(entry)) form.append(`ingredients[${index}][${key}]`, value ?? '');
    });
    form.append('package_photo', photo.file);
    return form;
}

