const pkg=require('./package.json')
const {mode,signingConfiguration}=require('./scripts/macos/signing.cjs')

const output=process.env.EDUBA_RELEASE_OUTPUT
module.exports={
  ...pkg.build,
  forceCodeSigning:true,
  mac:{...pkg.build.mac,...signingConfiguration()},
  directories:{...(pkg.build.directories??{}),...(output?{output}:{})},
  dmg:{...pkg.build.dmg,sign:mode()==='developer-id',title:`Eduba Scriptorium ${pkg.version}${mode()==='adhoc'?' Ad-hoc':''}`,artifactName:`Eduba Scriptorium ${pkg.version}${mode()==='adhoc'?' Ad-hoc':''}.dmg`}
}
