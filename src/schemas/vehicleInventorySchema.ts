export interface VehicleImageAsset {
  id: string;
  fileName: string;
  mimeType: string;
  dataUrlOrUri: string;
  angleTag: 'Exterior 3/4' | 'Interior' | 'Engine Bay' | 'Auction Sheet' | 'Underbody';
  isPrimary: boolean;
}

export interface VehicleInventoryRecord {
  id: string;
  make: string;
  model: string;
  trim: string;
  year: number;
  chassisCode: string;
  mileageKm: number;
  auctionGrade: {
    overallGrade: '5.0' | '4.5' | '4.0' | '3.5' | '3.0' | 'R';
    exteriorGrade: string;
    interiorGrade: string;
    auctionHouse: string;
    lotNumber: string;
    odometerVerified: boolean;
  };
  engineSpecs: {
    engineCode: string;
    displacementCc: number;
    fuel: 'Petrol' | 'Petrol Turbo' | 'Diesel' | 'Diesel Turbo' | 'Hybrid' | 'Diesel Plug-in Hybrid' | 'Electric';
    aspiration: 'Naturally Aspirated' | 'Single Turbo' | 'Twin Turbo' | 'Supercharged' | 'Dual-Motor AWD';
    horsepowerPs: number;
    torqueNm: number;
    transmission: string;
    drivetrain: string;
  };
  dimensions: {
    lengthMm: number;
    widthMm: number;
    heightMm: number;
    curbWeightKg: number;
  };
  location: 'Yokohama Yard' | 'Kobe Yard' | 'Nagoya Hub';
  fobUsd: number;
  images: VehicleImageAsset[];
  createdAt: string;
}

export const VEHICLE_INVENTORY_JSON_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://divianautoimports.jp/schemas/vehicle-inventory.json',
  title: 'VehicleInventoryRecord',
  description: 'Schema for Japanese used vehicle export inventory, auction grading, engine specs, dimensions, and multi-image assets.',
  type: 'object',
  required: [
    'id',
    'make',
    'model',
    'year',
    'chassisCode',
    'mileageKm',
    'auctionGrade',
    'engineSpecs',
    'dimensions',
    'location',
    'fobUsd',
    'images',
  ],
  properties: {
    id: {type: 'string', pattern: '^veh-[a-z0-9-]+$'},
    make: {type: 'string', minLength: 2, maxLength: 40},
    model: {type: 'string', minLength: 1, maxLength: 60},
    trim: {type: 'string', maxLength: 60},
    year: {type: 'integer', minimum: 1975, maximum: 2027},
    chassisCode: {type: 'string', minLength: 3, maxLength: 32},
    mileageKm: {type: 'integer', minimum: 0, maximum: 999999},
    location: {
      type: 'string',
      enum: ['Yokohama Yard', 'Kobe Yard', 'Nagoya Hub'],
    },
    fobUsd: {type: 'number', minimum: 1000},
    auctionGrade: {
      type: 'object',
      required: ['overallGrade', 'exteriorGrade', 'interiorGrade', 'auctionHouse', 'lotNumber'],
      properties: {
        overallGrade: {type: 'string', enum: ['5.0', '4.5', '4.0', '3.5', '3.0', 'R']},
        exteriorGrade: {type: 'string'},
        interiorGrade: {type: 'string', enum: ['A', 'B', 'C', 'D']},
        auctionHouse: {type: 'string'},
        lotNumber: {type: 'string'},
        odometerVerified: {type: 'boolean'},
      },
    },
    engineSpecs: {
      type: 'object',
      required: ['engineCode', 'displacementCc', 'fuel', 'aspiration', 'horsepowerPs', 'transmission', 'drivetrain'],
      properties: {
        engineCode: {type: 'string'},
        displacementCc: {type: 'integer', minimum: 0, maximum: 8000},
        fuel: {type: 'string', enum: ['Petrol', 'Petrol Turbo', 'Diesel', 'Diesel Turbo', 'Hybrid', 'Diesel Plug-in Hybrid', 'Electric']},
        aspiration: {type: 'string', enum: ['Naturally Aspirated', 'Single Turbo', 'Twin Turbo', 'Supercharged', 'Dual-Motor AWD']},
        horsepowerPs: {type: 'integer', minimum: 40, maximum: 1200},
        torqueNm: {type: 'integer', minimum: 50, maximum: 1500},
        transmission: {type: 'string'},
        drivetrain: {type: 'string'},
      },
    },
    dimensions: {
      type: 'object',
      required: ['lengthMm', 'widthMm', 'heightMm', 'curbWeightKg'],
      properties: {
        lengthMm: {type: 'integer', minimum: 2500, maximum: 6500},
        widthMm: {type: 'integer', minimum: 1300, maximum: 2300},
        heightMm: {type: 'integer', minimum: 1100, maximum: 2800},
        curbWeightKg: {type: 'integer', minimum: 600, maximum: 4000},
      },
    },
    images: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['id', 'fileName', 'mimeType', 'dataUrlOrUri', 'angleTag', 'isPrimary'],
        properties: {
          id: {type: 'string'},
          fileName: {type: 'string'},
          mimeType: {type: 'string', enum: ['image/jpeg', 'image/png', 'image/webp']},
          dataUrlOrUri: {type: 'string'},
          angleTag: {
            type: 'string',
            enum: ['Exterior 3/4', 'Interior', 'Engine Bay', 'Auction Sheet', 'Underbody'],
          },
          isPrimary: {type: 'boolean'},
        },
      },
    },
  },
} as const;

export function validateVehicleInput(record: Partial<VehicleInventoryRecord>): string[] {
  const errors: string[] = [];
  if (!record.make?.trim()) errors.push('Make is required.');
  if (!record.model?.trim()) errors.push('Model is required.');
  if (!record.chassisCode?.trim()) errors.push('Chassis code is required.');
  if (!record.year || record.year < 1975 || record.year > 2027) errors.push('Year must be between 1975 and 2027.');
  if (record.mileageKm === undefined || record.mileageKm < 0) errors.push('Mileage must be 0 km or higher.');
  if (!record.fobUsd || record.fobUsd < 500) errors.push('FOB price must be at least $500.');
  if (!record.engineSpecs?.engineCode?.trim()) errors.push('Engine code is required.');
  if (!record.dimensions?.lengthMm || !record.dimensions?.widthMm || !record.dimensions?.heightMm) {
    errors.push('Length, width, and height in mm are required for shipping CBM calculation.');
  }
  if (!record.dimensions?.curbWeightKg || record.dimensions.curbWeightKg < 500) {
    errors.push('Curb weight (kg) must be at least 500 kg.');
  }
  return errors;
}
