// Public procedural names only; no player log or wiki access.
import {GENERATED_PET_SOURCES,listGeneratedPetNames} from '../app/generated-pets.js';

const names=listGeneratedPetNames();
console.log(JSON.stringify({schemaVersion:1,kind:'eqemu-generated-pet-names',count:names.length,sources:GENERATED_PET_SOURCES,names},null,2));
